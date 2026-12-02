-- 0012 Moderation 2.0 (Developer 5: Moderation & Safety tools).
-- docs/ui-motion-spec.md "Moderation toolkit": roles, strikes, report queue, audit log, appeals; Thread moderators.
-- Fixes: B-04 (non-members could run thread_mod_action), B-10 (Thread bans lost on leave/re-join),
-- B-27 (appeals), B-38 (reports inserted pre-resolved), product-gaps #3 ("Spam or scam" = instant ban).
--
-- Principles
--  * Severity is explicit: an admin picks warn / remove / remove + strike / suspend N days / ban, with a reason.
--    Nothing is decided by matching words in the report reason.
--  * Strike ladder (180-day window, reversed strikes don't count): 1 warning, 2 = 24 h mute, 3 = 7-day suspension, 4 = ban.
--  * Removed content becomes a tombstone ("Removed by moderators: <reason>.") and the original is kept in the audit log
--    (moderation_actions.snapshot) so an approved appeal can restore it.
--  * Every action is written to moderation_actions. Users see their own actions (without who did it) via my_moderation().
-- Idempotent: safe to re-run.

-- ================================================================ schema
alter table public.moderation_actions
  add column if not exists report_id text,
  add column if not exists snapshot jsonb,
  add column if not exists rep_penalty int not null default 0,
  add column if not exists sanction text,
  add column if not exists sanction_until timestamptz,
  add column if not exists strike_level int,
  add column if not exists reversed_at timestamptz,
  add column if not exists reversed_by text,
  add column if not exists reverse_note text;
create index if not exists modactions_created_idx on public.moderation_actions(created_at desc);
create index if not exists modactions_target_user_idx on public.moderation_actions(target_user, created_at desc);
create index if not exists modactions_target_idx on public.moderation_actions(target_id);
create index if not exists modactions_scope_idx on public.moderation_actions(scope, created_at desc);

alter table public.strikes add column if not exists reversed boolean not null default false;
alter table public.appeals
  add column if not exists decided_by text,
  add column if not exists decided_at timestamptz,
  add column if not exists note text not null default '';
create index if not exists reports_target_idx on public.reports(target_type, target_id, status);

-- The audit log names the moderator, so only admins read it directly. Members use my_moderation().
drop policy if exists modactions_read on public.moderation_actions;
create policy modactions_read on public.moderation_actions for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------- Thread bans (B-10)
-- Bans live in their own table, so leaving and re-joining can't clear them. The thread_members row is kept
-- (banned = true) for older readers (guard_post_thread, feed, cloud loader) and can't be deleted by its user.
create table if not exists public.thread_bans (
  thread_id text not null references public.threads(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  reason text not null default '',
  banned_by text,
  was_member boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);
alter table public.thread_bans enable row level security;
insert into public.thread_bans (thread_id, user_id) select thread_id, user_id from public.thread_members where banned on conflict do nothing;

/** The caller's moderation power in a Thread: 'owner', 'admin', 'mod', 'pool_mod' or null (B-04: null means none). */
create or replace function public.thread_mod_role(p_thread text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from thread_members where thread_id = p_thread and user_id = auth.uid()::text and role = 'owner' and not banned) then 'owner'
    when public.is_admin() then 'admin'
    when exists (select 1 from thread_members where thread_id = p_thread and user_id = auth.uid()::text and role = 'mod' and not banned) then 'mod'
    when coalesce((select is_pool_mod from profiles where id = auth.uid()::text), false) then 'pool_mod'
  end
$$;

drop policy if exists thread_bans_read on public.thread_bans;
create policy thread_bans_read on public.thread_bans for select to authenticated
  using (user_id = auth.uid()::text or public.thread_mod_role(thread_id) is not null);

-- Invoker trigger (so current_user is the caller): members can't delete a banned row or re-join while banned.
-- Definer RPCs (thread_mod_action, delete_my_account) run as the owner and pass.
create or replace function public.guard_thread_member_ban() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user <> 'authenticated' then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.banned then raise exception 'You''re banned from this Thread.' using errcode = 'P0001'; end if;
    return old;
  end if;
  if exists (select 1 from thread_bans where thread_id = new.thread_id and user_id = new.user_id) then
    raise exception 'You''re banned from this Thread.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists thread_members_ban_guard on public.thread_members;
create trigger thread_members_ban_guard before insert or delete on public.thread_members
  for each row execute function public.guard_thread_member_ban();

-- Banned users can't post or comment in that Thread (checks the ban table, not only the member row).
create or replace function public.guard_thread_ban_post() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.thread_id is not null and exists (select 1 from thread_bans where thread_id = new.thread_id and user_id = new.author_id) then
    raise exception 'You''re banned from this Thread.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists posts_thread_ban_guard on public.posts;
create trigger posts_thread_ban_guard before insert on public.posts for each row execute function public.guard_thread_ban_post();

create or replace function public.guard_thread_ban_comment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from posts p join thread_bans b on b.thread_id = p.thread_id where p.id = new.post_id and b.user_id = new.author_id) then
    raise exception 'You''re banned from this Thread.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists comments_thread_ban_guard on public.comments;
create trigger comments_thread_ban_guard before insert on public.comments for each row execute function public.guard_thread_ban_comment();

-- ---------------------------------------------------------------- reports can't be filed pre-resolved (B-38)
create or replace function public.pin_report_open() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' then
    new.status := 'open';
    new.resolved_by := null;
    new.resolved_at := null;
    new.created_at := now();
    if length(btrim(coalesce(new.reason, ''))) = 0 then raise exception 'Pick a reason for the report.' using errcode = 'P0001'; end if;
    new.reason := left(new.reason, 300);
  end if;
  return new;
end $$;
drop trigger if exists reports_pin_open on public.reports;
create trigger reports_pin_open before insert on public.reports for each row execute function public.pin_report_open();

-- ================================================================ internal helpers (not callable by clients)
create or replace function public.mod_recount_thread(p_thread text) returns void
language sql security definer set search_path = public as $$
  update threads set member_count = (select count(*) from thread_members where thread_id = p_thread and not banned) where id = p_thread
$$;

/** Opportunities belong to another package (0013); read them defensively so the queue works before and after it ships. */
create or replace function public.mod_opportunity_info(p_id text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare j jsonb; org jsonb;
begin
  if to_regclass('public.opportunities') is null then return null; end if;
  execute 'select to_jsonb(o) from public.opportunities o where o.id::text = $1' into j using p_id;
  if j is null then return null; end if;
  if j ? 'org_id' and j->>'org_id' is not null and to_regclass('public.orgs') is not null then
    execute 'select to_jsonb(g) from public.orgs g where g.id::text = $1' into org using j->>'org_id';
  end if;
  return jsonb_build_object(
    'title', coalesce(j->>'title', j->>'role', 'Opportunity'),
    'org', coalesce(org->>'name', j->>'org_name', j->>'company', j->>'org', ''),
    'body', coalesce(j->>'description', j->>'body', ''),
    'status', j->>'status',
    'author', coalesce(j->>'posted_by', j->>'created_by', j->>'author_id', j->>'owner_id', j->>'user_id'));
end $$;

create or replace function public.mod_set_opportunity_status(p_id text, p_statuses text[]) returns text
language plpgsql security definer set search_path = public as $$
declare s text; n int;
begin
  if to_regclass('public.opportunities') is null then return null; end if;
  foreach s in array p_statuses loop
    begin
      execute 'update public.opportunities set status = $2 where id::text = $1' using p_id, s;
      get diagnostics n = row_count;
      if n > 0 then return s; end if;
    exception when others then
      -- status value not allowed by that table's check constraint: try the next one
      null;
    end;
  end loop;
  return null;
end $$;

/** What a report points at: author, title, preview, context line and an in-app link. */
create or replace function public.mod_target_info(p_type text, p_id text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb; o jsonb;
begin
  if p_type = 'post' then
    select jsonb_build_object('author', p.author_id, 'title', p.title,
        'preview', coalesce(nullif(p.body, ''), p.code, p.link, ''),
        'context', case when t.id is not null then 't/' || t.slug else 'Feed post' end,
        'href', '/post/' || p.id, 'thread_id', p.thread_id)
      into v from posts p left join threads t on t.id = p.thread_id where p.id = p_id;
  elsif p_type = 'comment' then
    select jsonb_build_object('author', cm.author_id, 'title', null, 'preview', cm.body,
        'context', 'Comment on "' || left(coalesce(p.title, p.body, ''), 60) || '"',
        'href', '/post/' || cm.post_id, 'thread_id', p.thread_id)
      into v from comments cm left join posts p on p.id = cm.post_id where cm.id = p_id;
  elsif p_type = 'message' then
    select jsonb_build_object('author', m.sender_id, 'title', null,
        'preview', coalesce(nullif(m.body, ''), m.code, case when m.media_url is not null or m.media is not null then '[media]' end, ''),
        'context', case when cv.kind = 'dm' then 'Direct message' else 'In ' || coalesce(cv.title, 'a chat') end,
        'href', case when cv.kind = 'dm' or cv.id is null then null else '/chat/' || cv.id end)
      into v from messages m left join conversations cv on cv.id = m.conversation_id where m.id = p_id;
  elsif p_type = 'user' then
    select jsonb_build_object('author', u.id, 'title', u.name || ' (@' || u.username || ')', 'preview', coalesce(u.bio, ''),
        'context', 'Profile', 'href', '/profile/' || u.id)
      into v from profiles u where u.id = p_id;
  elsif p_type = 'group' then
    select jsonb_build_object('author', cv.created_by, 'title', cv.title, 'preview', coalesce(cv.description, ''),
        'context', 'Group', 'href', '/chat/' || cv.id)
      into v from conversations cv where cv.id = p_id;
  elsif p_type = 'thread' then
    select jsonb_build_object('author', t.created_by, 'title', 't/' || t.slug, 'preview', t.description,
        'context', 'Thread', 'href', '/thread/' || t.id)
      into v from threads t where t.id = p_id;
  elsif p_type = 'opportunity' then
    o := mod_opportunity_info(p_id);
    if o is not null then
      v := jsonb_build_object('author', o->>'author', 'title', o->>'title', 'preview', o->>'body',
        'context', coalesce(nullif(o->>'org', ''), 'Opportunity'), 'href', '/opportunities/' || p_id, 'status', o->>'status');
    end if;
  end if;
  return coalesce(v, jsonb_build_object('author', null, 'title', null, 'preview', '[deleted]', 'context', p_type, 'href', null, 'missing', true));
end $$;

/** Replaces content with a tombstone and returns the original (stored in the audit log for appeals). */
create or replace function public.mod_tombstone(p_type text, p_id text, p_text text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare snap jsonb; o jsonb; s text;
begin
  if p_type = 'post' then
    select jsonb_build_object('type', type, 'title', title, 'body', body, 'code', code, 'lang', lang, 'link', link, 'media', media, 'pinned', pinned)
      into snap from posts where id = p_id;
    if snap is null then return null; end if;
    update posts set type = 'text', title = case when title is null then null else '[removed]' end, body = p_text,
      code = null, lang = null, link = null, media = null, pinned = false where id = p_id;
  elsif p_type = 'comment' then
    select jsonb_build_object('body', body) into snap from comments where id = p_id;
    if snap is null then return null; end if;
    update comments set body = p_text where id = p_id;
  elsif p_type = 'message' then
    select jsonb_build_object('type', type, 'body', body, 'code', code, 'lang', lang, 'poll', poll, 'media_url', media_url, 'media', media)
      into snap from messages where id = p_id;
    if snap is null then return null; end if;
    update messages set type = case when type in ('system', 'welcome') then type else 'text' end, body = p_text,
      code = null, lang = null, poll = null, media_url = null, media = null where id = p_id;
  elsif p_type = 'user' then
    select jsonb_build_object('bio', bio) into snap from profiles where id = p_id;
    if snap is null then return null; end if;
    update profiles set bio = '' where id = p_id;
  elsif p_type = 'group' then
    select jsonb_build_object('description', description) into snap from conversations where id = p_id;
    if snap is null then return null; end if;
    update conversations set description = p_text where id = p_id;
  elsif p_type = 'thread' then
    select jsonb_build_object('description', description) into snap from threads where id = p_id;
    if snap is null then return null; end if;
    update threads set description = p_text where id = p_id;
  elsif p_type = 'opportunity' then
    o := mod_opportunity_info(p_id);
    if o is null then return null; end if;
    s := mod_set_opportunity_status(p_id, array['removed', 'hidden', 'rejected', 'closed']);
    if s is null then
      raise exception 'This opportunity couldn''t be hidden automatically. Ban or suspend the poster instead.' using errcode = 'P0001';
    end if;
    snap := jsonb_build_object('status', o->>'status');
  else
    raise exception 'Remove isn''t available for % reports. Dismiss it or act on the account.', p_type using errcode = 'P0001';
  end if;
  return snap;
end $$;

create or replace function public.mod_restore(p_type text, p_id text, snap jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if snap is null then return; end if;
  if p_type = 'post' then
    update posts set type = coalesce(snap->>'type', 'text'), title = snap->>'title', body = coalesce(snap->>'body', ''),
      code = snap->>'code', lang = snap->>'lang', link = snap->>'link', media = nullif(snap->'media', 'null'::jsonb),
      pinned = coalesce((snap->>'pinned')::boolean, false) where id = p_id;
  elsif p_type = 'comment' then
    update comments set body = coalesce(snap->>'body', '') where id = p_id;
  elsif p_type = 'message' then
    update messages set type = coalesce(snap->>'type', 'text'), body = coalesce(snap->>'body', ''), code = snap->>'code',
      lang = snap->>'lang', poll = nullif(snap->'poll', 'null'::jsonb), media_url = snap->>'media_url',
      media = nullif(snap->'media', 'null'::jsonb) where id = p_id;
  elsif p_type = 'user' then
    update profiles set bio = coalesce(snap->>'bio', '') where id = p_id;
  elsif p_type = 'group' then
    update conversations set description = coalesce(snap->>'description', '') where id = p_id;
  elsif p_type = 'thread' then
    update threads set description = coalesce(snap->>'description', '') where id = p_id;
  elsif p_type = 'opportunity' and snap->>'status' is not null then
    perform mod_set_opportunity_status(p_id, array[snap->>'status']);
  end if;
end $$;

create or replace function public.mod_thread_unban(p_thread text, p_user text) returns void
language plpgsql security definer set search_path = public as $$
declare b thread_bans;
begin
  delete from thread_bans where thread_id = p_thread and user_id = p_user returning * into b;
  if b.user_id is not null and not b.was_member then
    delete from thread_members where thread_id = p_thread and user_id = p_user and banned;
  else
    update thread_members set banned = false where thread_id = p_thread and user_id = p_user;
  end if;
  perform mod_recount_thread(p_thread);
end $$;

/** Undo an action (appeal approved, or a Thread mod restoring a post): content, strike, sanction, Rep, Thread ban. */
create or replace function public.mod_reverse(p_action text, p_actor text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare a moderation_actions;
begin
  select * into a from moderation_actions where id = p_action;
  if a.id is null or a.reversed_at is not null then return; end if;
  if a.snapshot is not null then perform mod_restore(a.target_type, a.target_id, a.snapshot); end if;
  update strikes set reversed = true where action_id = a.id;
  if a.target_user is not null then
    if a.sanction = 'mute' then
      update profiles set muted_until = null where id = a.target_user and muted_until <= coalesce(a.sanction_until, now()) + interval '1 minute';
    elsif a.sanction = 'suspend' then
      update profiles set suspended_until = null where id = a.target_user and suspended_until <= coalesce(a.sanction_until, now()) + interval '1 minute';
    elsif a.sanction = 'ban' and not exists (
      select 1 from moderation_actions x where x.target_user = a.target_user and x.sanction = 'ban' and x.reversed_at is null and x.id <> a.id
    ) then
      update profiles set banned = false where id = a.target_user;
    end if;
    if a.action = 'ban' and a.scope like 'thread:%' then
      perform mod_thread_unban(substr(a.scope, 8), a.target_user);
    end if;
    if a.rep_penalty > 0 then
      perform add_rep(a.target_user, 'Moderation reversed', a.rep_penalty, a.target_id);
    end if;
  end if;
  update moderation_actions set reversed_at = now(), reversed_by = p_actor, reverse_note = left(coalesce(p_note, ''), 500) where id = a.id;
end $$;

-- ================================================================ strike ladder
/** Strike ladder: 1 warning, 2 = 24 h mute, 3 = 7-day suspension, 4 = ban. p_severe only when an admin explicitly chose a ban-level strike. */
create or replace function public.apply_strike(p_user text, p_reason text, p_action text, p_severe boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare n int; v_until timestamptz; v_sanction text; v_lead text;
begin
  if p_user is null or p_user in ('system', 'bot') then return 0; end if;
  select count(*) + 1 into n from strikes where user_id = p_user and not reversed and created_at > now() - interval '180 days';
  if p_severe then n := 4; end if;
  n := least(n, 4);
  insert into strikes (user_id, level, action_id, reason) values (p_user, n, p_action, coalesce(p_reason, ''));
  if n = 1 then
    v_sanction := 'warning'; v_lead := 'Warning (strike 1 of 4): ';
  elsif n = 2 then
    v_until := now() + interval '24 hours'; v_sanction := 'mute'; v_lead := 'Muted for 24 hours (strike 2 of 4): ';
    update profiles set muted_until = greatest(coalesce(muted_until, now()), v_until) where id = p_user;
  elsif n = 3 then
    v_until := now() + interval '7 days'; v_sanction := 'suspend'; v_lead := 'Suspended for 7 days (strike 3 of 4): ';
    update profiles set suspended_until = greatest(coalesce(suspended_until, now()), v_until) where id = p_user;
  else
    v_sanction := 'ban'; v_lead := 'Account banned (strike 4 of 4): ';
    update profiles set banned = true where id = p_user;
  end if;
  if p_action is not null then
    update moderation_actions set strike_level = n, sanction = v_sanction, sanction_until = v_until where id = p_action;
  end if;
  insert into notifications(user_id, icon, text, href)
    values (p_user, 'shield', v_lead || coalesce(nullif(p_reason, ''), 'community guidelines') || '. You can appeal once.', '/appeals');
  return n;
end $$;

-- ================================================================ admin: report queue + actions
drop function if exists public.moderate(text, text);
/**
 * Admin action on a report (every open report on the same target is resolved together):
 *   dismiss | warn | remove | remove_strike | suspend (p_days, 1-365) | ban.
 * suspend and ban also remove the reported content unless p_remove = false.
 */
create or replace function public.moderate(p_report text, p_action text, p_reason text default null, p_days int default null, p_remove boolean default true)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; r reports; v_reason text; v_author text; v_aid text; v_snap jsonb; v_level int; v_days int; v_info jsonb; v_what text;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  select * into r from reports where id = p_report;
  if r.id is null then raise exception 'Report not found.' using errcode = 'P0001'; end if;
  if r.status <> 'open' then raise exception 'This report was already handled.' using errcode = 'P0001'; end if;
  if p_action not in ('dismiss', 'warn', 'remove', 'remove_strike', 'suspend', 'ban') then
    raise exception 'Unknown action.' using errcode = 'P0001';
  end if;
  v_reason := left(btrim(coalesce(nullif(btrim(p_reason), ''), r.reason)), 300);
  v_info := mod_target_info(r.target_type, r.target_id);
  v_author := v_info->>'author';
  v_what := case r.target_type when 'user' then 'profile' when 'opportunity' then 'opportunity' else r.target_type end;

  if p_action = 'dismiss' then
    insert into moderation_actions (actor_id, target_type, target_id, action, reason, report_id)
      values (uid, r.target_type, r.target_id, 'dismiss', v_reason, r.id) returning id into v_aid;
    update reports set status = 'dismissed', resolved_by = uid, resolved_at = now()
      where target_type = r.target_type and target_id = r.target_id and status = 'open';
    return jsonb_build_object('action_id', v_aid);
  end if;

  if p_action <> 'remove' and (v_author is null or v_author in ('system', 'bot')) then
    raise exception 'There''s no member account behind this (deleted or system content). Remove or dismiss it.' using errcode = 'P0001';
  end if;
  if v_author is not null and p_action in ('remove_strike', 'suspend', 'ban')
     and exists (select 1 from profiles where id = v_author and is_admin) then
    raise exception 'Admins can''t be sanctioned from the queue.' using errcode = 'P0001';
  end if;

  insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason, report_id)
    values (uid, r.target_type, r.target_id, case when v_author in ('system', 'bot') then null else v_author end, p_action, v_reason, r.id)
    returning id into v_aid;

  if p_action in ('remove', 'remove_strike') or (p_action in ('suspend', 'ban') and coalesce(p_remove, true) and r.target_type <> 'user') then
    v_snap := mod_tombstone(r.target_type, r.target_id, 'Removed by Shipyard moderators: ' || v_reason || '.');
    update moderation_actions set snapshot = v_snap where id = v_aid;
  end if;

  if v_author is not null and v_author not in ('system', 'bot') then
    if p_action = 'warn' then
      update moderation_actions set sanction = 'warning' where id = v_aid;
      insert into notifications(user_id, icon, text, href) values (v_author, 'shield',
        'Warning from the moderators about your ' || v_what || ': ' || v_reason || '. No strike this time. You can appeal once.', '/appeals');
    elsif p_action = 'remove' then
      insert into notifications(user_id, icon, text, href) values (v_author, 'shield',
        'A moderator removed your ' || v_what || ': ' || v_reason || '. No strike was given. You can appeal once.', '/appeals');
    elsif p_action = 'remove_strike' then
      perform add_rep(v_author, 'Content removed by moderators', -50, r.target_id);
      update moderation_actions set rep_penalty = 50 where id = v_aid;
      v_level := apply_strike(v_author, 'Your ' || v_what || ' was removed (' || v_reason || ', -50 Rep)', v_aid, false);
    elsif p_action = 'suspend' then
      v_days := greatest(1, least(coalesce(p_days, 7), 365));
      update profiles set suspended_until = greatest(coalesce(suspended_until, now()), now() + make_interval(days => v_days)) where id = v_author;
      update moderation_actions set sanction = 'suspend', sanction_until = now() + make_interval(days => v_days) where id = v_aid;
      insert into notifications(user_id, icon, text, href) values (v_author, 'shield',
        'Your account is suspended for ' || v_days || ' day' || case when v_days = 1 then '' else 's' end || ': ' || v_reason || '. You can appeal once.', '/appeals');
    elsif p_action = 'ban' then
      update profiles set banned = true where id = v_author;
      update moderation_actions set sanction = 'ban' where id = v_aid;
      insert into notifications(user_id, icon, text, href) values (v_author, 'shield',
        'Your account was banned: ' || v_reason || '. You can appeal once.', '/appeals');
    end if;
  end if;

  update reports set status = 'actioned', resolved_by = uid, resolved_at = now()
    where target_type = r.target_type and target_id = r.target_id and status = 'open';
  return jsonb_build_object('action_id', v_aid, 'strike_level', v_level);
end $$;

/** Open reports grouped by target, with preview, reporter count and reasons (admins only). */
create or replace function public.admin_report_queue() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((
    select jsonb_agg(x order by (x->>'reporter_count')::int desc, x->>'first_at') from (
      select jsonb_build_object(
        'report_id', g.report_id, 'target_type', g.target_type, 'target_id', g.target_id,
        'report_count', g.n, 'reporter_count', g.reporters, 'first_at', g.first_at, 'last_at', g.last_at,
        'reasons', (select jsonb_agg(jsonb_build_object('reason', rs.reason, 'n', rs.n) order by rs.n desc)
                    from (select r2.reason, count(*) n from reports r2 where r2.target_type = g.target_type and r2.target_id = g.target_id and r2.status = 'open' group by r2.reason) rs),
        'reporters', (select jsonb_agg(jsonb_build_object('name', rp.name, 'username', rp.username, 'reason', r3.reason, 'at', r3.created_at) order by r3.created_at desc)
                      from (select * from reports r3 where r3.target_type = g.target_type and r3.target_id = g.target_id and r3.status = 'open' order by r3.created_at desc limit 10) r3
                      left join profiles rp on rp.id = r3.reporter_id),
        'info', i.info,
        'author_name', au.name, 'author_username', au.username,
        'author_strikes', (select count(*) from strikes s where s.user_id = au.id and not s.reversed and s.created_at > now() - interval '180 days'),
        'author_banned', au.banned, 'author_suspended_until', au.suspended_until,
        'removed', exists (select 1 from moderation_actions ma where ma.target_type = g.target_type and ma.target_id = g.target_id
                           and ma.snapshot is not null and ma.reversed_at is null)
      ) as x
      from (
        select r.target_type, r.target_id, count(*) n, count(distinct r.reporter_id) reporters,
               min(r.created_at) first_at, max(r.created_at) last_at,
               (array_agg(r.id order by r.created_at desc))[1] report_id
        from reports r where r.status = 'open' group by r.target_type, r.target_id
      ) g
      cross join lateral (select mod_target_info(g.target_type, g.target_id) as info) i
      left join profiles au on au.id = i.info->>'author'
    ) q
  ), '[]'::jsonb);
end $$;

/** Queue, audit and appeal counters for the admin console. */
create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'open_reports', (select count(*) from reports where status = 'open'),
    'open_targets', (select count(*) from (select distinct target_type, target_id from reports where status = 'open') t),
    'oldest_open', (select min(created_at) from reports where status = 'open'),
    'actions_week', (select count(*) from moderation_actions where created_at > now() - interval '7 days'),
    'removals_week', (select count(*) from moderation_actions where created_at > now() - interval '7 days' and snapshot is not null),
    'open_appeals', (select count(*) from appeals where status = 'open'),
    'banned', (select count(*) from profiles where banned),
    'suspended', (select count(*) from profiles where suspended_until > now())
  );
end $$;

/** Member search for the admin console (name, @username or id). */
create or replace function public.admin_find_users(p_q text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q text := lower(btrim(coalesce(p_q, '')));
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  q := ltrim(q, '@');
  if length(q) < 2 then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'username', u.username, 'rep', u.rep, 'banned', u.banned,
             'suspended_until', u.suspended_until, 'muted_until', u.muted_until, 'is_pool_mod', u.is_pool_mod, 'is_admin', u.is_admin,
             'strikes', (select count(*) from strikes s where s.user_id = u.id and not s.reversed and s.created_at > now() - interval '180 days'))
           order by (u.username = q) desc, u.username)
    from (select * from profiles p
          where p.id = p_q or lower(p.username) like '%' || q || '%' or lower(p.name) like '%' || q || '%'
          order by (lower(p.username) = q) desc, p.username limit 30) u
  ), '[]'::jsonb);
end $$;

/** Everything about one member for the admin console: sanctions, strikes, actions, reports, appeals. */
create or replace function public.admin_user_detail(p_user text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u profiles;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  select * into u from profiles where id = p_user;
  if u.id is null then raise exception 'Member not found.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'user', jsonb_build_object('id', u.id, 'name', u.name, 'username', u.username, 'rep', u.rep, 'bio', u.bio,
      'banned', u.banned, 'suspended_until', u.suspended_until, 'muted_until', u.muted_until,
      'is_pool_mod', u.is_pool_mod, 'is_admin', u.is_admin, 'created_at', u.created_at, 'last_seen_at', u.last_seen_at),
    'strikes', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'level', s.level, 'reason', s.reason, 'reversed', s.reversed, 'created_at', s.created_at)
                         order by s.created_at desc) from strikes s where s.user_id = u.id), '[]'::jsonb),
    'actions', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'action', a.action, 'reason', a.reason, 'scope', a.scope,
                           'target_type', a.target_type, 'target_id', a.target_id, 'sanction', a.sanction, 'sanction_until', a.sanction_until,
                           'strike_level', a.strike_level, 'reversed_at', a.reversed_at, 'actor_name', ap.name, 'created_at', a.created_at)
                         order by a.created_at desc)
                         from (select * from moderation_actions where target_user = u.id order by created_at desc limit 100) a
                         left join profiles ap on ap.id = a.actor_id), '[]'::jsonb),
    'reports_against', (select count(*) from reports r where r.target_type = 'user' and r.target_id = u.id),
    'reports_filed', (select count(*) from reports r where r.reporter_id = u.id),
    'appeals', coalesce((select jsonb_agg(jsonb_build_object('id', ap.id, 'status', ap.status, 'text', ap.text, 'note', ap.note, 'created_at', ap.created_at)
                         order by ap.created_at desc) from appeals ap where ap.user_id = u.id), '[]'::jsonb)
  );
end $$;

/**
 * Admin actions on an account: warn | strike | mute (p_days, default 1) | unmute | suspend (p_days, default 7) | unsuspend |
 * ban | unban | make_pool_mod | remove_pool_mod. A reason is required and every action is logged.
 */
create or replace function public.admin_user_action(p_user text, p_action text, p_reason text, p_days int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; u profiles; v_reason text := left(btrim(coalesce(p_reason, '')), 300); v_aid text; v_days int; v_level int; v_until timestamptz;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  select * into u from profiles where id = p_user;
  if u.id is null then raise exception 'Member not found.' using errcode = 'P0001'; end if;
  if u.id = uid then raise exception 'You can''t moderate your own account.' using errcode = 'P0001'; end if;
  if p_action not in ('warn', 'strike', 'mute', 'unmute', 'suspend', 'unsuspend', 'ban', 'unban', 'make_pool_mod', 'remove_pool_mod') then
    raise exception 'Unknown action.' using errcode = 'P0001';
  end if;
  if length(v_reason) < 3 then raise exception 'Add a reason (it''s shown to the member and kept in the audit log).' using errcode = 'P0001'; end if;
  if u.is_admin and p_action in ('strike', 'mute', 'suspend', 'ban') then
    raise exception 'Admins can''t be sanctioned. Remove their admin role first.' using errcode = 'P0001';
  end if;
  insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason)
    values (uid, 'user', u.id, u.id, p_action, v_reason) returning id into v_aid;

  if p_action = 'warn' then
    update moderation_actions set sanction = 'warning' where id = v_aid;
    insert into notifications(user_id, icon, text, href) values (u.id, 'shield', 'Warning from the moderators: ' || v_reason || '. No strike this time. You can appeal once.', '/appeals');
  elsif p_action = 'strike' then
    v_level := apply_strike(u.id, v_reason, v_aid, false);
  elsif p_action = 'mute' then
    v_days := greatest(1, least(coalesce(p_days, 1), 30));
    v_until := now() + make_interval(days => v_days);
    update profiles set muted_until = greatest(coalesce(muted_until, now()), v_until) where id = u.id;
    update moderation_actions set sanction = 'mute', sanction_until = v_until where id = v_aid;
    insert into notifications(user_id, icon, text, href) values (u.id, 'shield', 'You''re muted for ' || v_days || ' day' || case when v_days = 1 then '' else 's' end || ': ' || v_reason || '. You can appeal once.', '/appeals');
  elsif p_action = 'unmute' then
    update profiles set muted_until = null where id = u.id;
    insert into notifications(user_id, icon, text, href) values (u.id, 'shield', 'Your mute was lifted: ' || v_reason || '.', '/appeals');
  elsif p_action = 'suspend' then
    v_days := greatest(1, least(coalesce(p_days, 7), 365));
    v_until := now() + make_interval(days => v_days);
    update profiles set suspended_until = greatest(coalesce(suspended_until, now()), v_until) where id = u.id;
    update moderation_actions set sanction = 'suspend', sanction_until = v_until where id = v_aid;
    insert into notifications(user_id, icon, text, href) values (u.id, 'shield', 'Your account is suspended for ' || v_days || ' day' || case when v_days = 1 then '' else 's' end || ': ' || v_reason || '. You can appeal once.', '/appeals');
  elsif p_action = 'unsuspend' then
    update profiles set suspended_until = null where id = u.id;
    insert into notifications(user_id, icon, text, href) values (u.id, 'shield', 'Your suspension was lifted: ' || v_reason || '.', '/appeals');
  elsif p_action = 'ban' then
    update profiles set banned = true where id = u.id;
    update moderation_actions set sanction = 'ban' where id = v_aid;
    insert into notifications(user_id, icon, text, href) values (u.id, 'shield', 'Your account was banned: ' || v_reason || '. You can appeal once.', '/appeals');
  elsif p_action = 'unban' then
    update profiles set banned = false where id = u.id;
    insert into notifications(user_id, icon, text, href) values (u.id, 'shield', 'Your ban was lifted: ' || v_reason || '.', '/appeals');
  elsif p_action = 'make_pool_mod' then
    update profiles set is_pool_mod = true where id = u.id;
    insert into notifications(user_id, icon, text, href) values (u.id, 'shield', 'You''re now a Pool mod. Thanks for helping keep Shipyard kind.', '/');
  elsif p_action = 'remove_pool_mod' then
    update profiles set is_pool_mod = false where id = u.id;
    insert into notifications(user_id, icon, text, href) values (u.id, 'shield', 'Your Pool mod role was removed: ' || v_reason || '.', '/appeals');
  end if;
  return jsonb_build_object('action_id', v_aid, 'strike_level', v_level);
end $$;

/** The audit log (admins). Optional filter by member. */
create or replace function public.admin_audit_log(p_limit int default 100, p_before timestamptz default null, p_user text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'created_at', a.created_at, 'action', a.action, 'reason', a.reason, 'scope', a.scope,
             'target_type', a.target_type, 'target_id', a.target_id, 'target_user', a.target_user, 'target_name', tu.name, 'target_username', tu.username,
             'actor_id', a.actor_id, 'actor_name', ac.name, 'strike_level', a.strike_level, 'sanction', a.sanction, 'sanction_until', a.sanction_until,
             'reversed_at', a.reversed_at, 'reverse_note', a.reverse_note, 'has_snapshot', a.snapshot is not null)
           order by a.created_at desc)
    from (select * from moderation_actions m
          where (p_before is null or m.created_at < p_before) and (p_user is null or m.target_user = p_user or m.actor_id = p_user)
          order by m.created_at desc limit greatest(1, least(coalesce(p_limit, 100), 300))) a
    left join profiles tu on tu.id = a.target_user
    left join profiles ac on ac.id = a.actor_id
  ), '[]'::jsonb);
end $$;

-- ================================================================ appeals
-- Actions a member can appeal (sanctions and removals; not role grants, pins or flair).
create or replace function public.mod_appealable(p_action text) returns boolean
language sql immutable set search_path = public as $$
  select p_action in ('warn', 'remove', 'remove_strike', 'suspend', 'ban', 'strike', 'mute', 'remove_post', 'remove_comment', 'delete', 'timeout')
$$;

/** The caller's own moderation history: what happened, why, strike level, appeal status. Never names the moderator. */
create or replace function public.my_moderation() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'profile', (select jsonb_build_object('banned', p.banned, 'suspended_until', p.suspended_until, 'muted_until', p.muted_until,
                  'active_strikes', (select count(*) from strikes s where s.user_id = uid and not s.reversed and s.created_at > now() - interval '180 days'))
                from profiles p where p.id = uid),
    'actions', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', a.id, 'created_at', a.created_at, 'action', a.action, 'reason', a.reason,
          'where', case when a.scope like 'thread:%' then coalesce('t/' || t.slug, 'a Thread') when a.scope like 'chat:%' then 'a chat' else 'Shipyard' end,
          'target_type', a.target_type,
          'content', left(coalesce(a.snapshot->>'body', a.snapshot->>'bio', a.snapshot->>'description', ''), 280),
          'strike_level', a.strike_level, 'sanction', a.sanction, 'sanction_until', a.sanction_until,
          'reversed_at', a.reversed_at, 'reverse_note', a.reverse_note,
          'appeal', case when ap.id is null then null else jsonb_build_object('id', ap.id, 'status', ap.status, 'text', ap.text, 'note', ap.note,
                       'created_at', ap.created_at, 'decided_at', ap.decided_at) end,
          'can_appeal', ap.id is null and a.reversed_at is null and a.created_at > now() - interval '30 days')
        order by a.created_at desc)
      from moderation_actions a
      left join appeals ap on ap.action_id = a.id and ap.user_id = uid
      left join threads t on a.scope like 'thread:%' and t.id = substr(a.scope, 8)
      where a.target_user = uid and mod_appealable(a.action)
    ), '[]'::jsonb)
  );
end $$;

drop function if exists public.appeal(text, text);
/** One appeal per action, within 30 days, 10-1000 characters. */
create or replace function public.appeal(p_action text, p_text text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; a moderation_actions; v_text text := btrim(coalesce(p_text, '')); v_id text; n int;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into a from moderation_actions where id = p_action;
  if a.id is null or a.target_user is distinct from uid then
    raise exception 'You can only appeal actions taken on your own account.' using errcode = 'P0001';
  end if;
  if not mod_appealable(a.action) then raise exception 'This action can''t be appealed.' using errcode = 'P0001'; end if;
  if a.reversed_at is not null then raise exception 'This action was already reversed.' using errcode = 'P0001'; end if;
  if a.created_at < now() - interval '30 days' then raise exception 'Appeals must be filed within 30 days.' using errcode = 'P0001'; end if;
  if length(v_text) < 10 then raise exception 'Tell us a bit more (at least 10 characters).' using errcode = 'P0001'; end if;
  if length(v_text) > 1000 then raise exception 'Keep it under 1,000 characters.' using errcode = 'P0001'; end if;
  perform check_content(v_text);
  select count(*) into n from appeals where user_id = uid and created_at > now() - interval '1 day';
  if n >= 5 then raise exception 'You can file 5 appeals a day.' using errcode = 'P0001'; end if;
  insert into appeals (action_id, user_id, text) values (a.id, uid, v_text) returning id into v_id;
  return v_id;
exception when unique_violation then
  raise exception 'You''ve already appealed this action (one appeal per action).' using errcode = 'P0001';
end $$;

/** Appeals for review (admins): status 'open' (default), 'upheld', 'overturned' or 'all'. */
create or replace function public.admin_appeals(p_status text default 'open') returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'id', ap.id, 'created_at', ap.created_at, 'status', ap.status, 'text', ap.text, 'note', ap.note, 'decided_at', ap.decided_at,
        'user_id', ap.user_id, 'user_name', u.name, 'username', u.username,
        'action_id', a.id, 'action', a.action, 'reason', a.reason, 'scope', a.scope, 'target_type', a.target_type, 'target_id', a.target_id,
        'action_at', a.created_at, 'actor_name', ac.name, 'strike_level', a.strike_level, 'sanction', a.sanction, 'sanction_until', a.sanction_until,
        'content', left(coalesce(a.snapshot->>'body', a.snapshot->>'bio', a.snapshot->>'description', ''), 500))
      order by ap.created_at)
    from appeals ap
    join moderation_actions a on a.id = ap.action_id
    left join profiles u on u.id = ap.user_id
    left join profiles ac on ac.id = a.actor_id
    where coalesce(p_status, 'open') = 'all' or ap.status = coalesce(p_status, 'open')
  ), '[]'::jsonb);
end $$;

/** Decide an appeal: 'approve' reverses the action (restores content, lifts the sanction, voids the strike); 'reject' keeps it. A note is required. */
create or replace function public.admin_decide_appeal(p_appeal text, p_decision text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; ap appeals; v_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  select * into ap from appeals where id = p_appeal for update;
  if ap.id is null then raise exception 'Appeal not found.' using errcode = 'P0001'; end if;
  if ap.status <> 'open' then raise exception 'This appeal was already decided.' using errcode = 'P0001'; end if;
  if p_decision not in ('approve', 'reject') then raise exception 'Unknown decision.' using errcode = 'P0001'; end if;
  if length(v_note) < 3 then raise exception 'Add a short note for the member.' using errcode = 'P0001'; end if;
  if p_decision = 'approve' then
    perform mod_reverse(ap.action_id, uid, v_note);
    update appeals set status = 'overturned', note = v_note, decided_by = uid, decided_at = now() where id = ap.id;
    insert into notifications(user_id, icon, text, href) values (ap.user_id, 'shield', 'Your appeal was approved and the action was reversed: ' || v_note, '/appeals');
  else
    update appeals set status = 'upheld', note = v_note, decided_by = uid, decided_at = now() where id = ap.id;
    insert into notifications(user_id, icon, text, href) values (ap.user_id, 'shield', 'Your appeal was reviewed and the decision stands: ' || v_note, '/appeals');
  end if;
  insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason)
    values (uid, 'appeal', ap.id, ap.user_id, case when p_decision = 'approve' then 'appeal_approved' else 'appeal_rejected' end, v_note);
end $$;

-- ================================================================ Thread moderation
drop function if exists public.thread_mod_action(text, text, text);
/**
 * Thread moderation by the owner, its mods, Pool mods and admins (B-04: non-members are refused).
 *   remove_post / restore_post / pin / unpin / pin_post (toggle) / set_flair (p_value)     target = post id
 *   remove_comment                                                                         target = comment id
 *   dismiss_reports (p_value 'post' | 'comment')                                           target = post or comment id
 *   ban (reason required) / unban                                                          target = user id
 *   add_mod (alias make_mod) / remove_mod   (owner or admin; a mod may remove themselves)  target = user id
 *   set_rules / set_description (p_value)                                                  target unused
 */
create or replace function public.thread_mod_action(p_thread text, p_action text, p_target text default null, p_reason text default null, p_value text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid text := auth.uid()::text; v_role text; th threads; p posts; cm comments; v_reason text := left(btrim(coalesce(p_reason, '')), 300);
  v_value text := btrim(coalesce(p_value, '')); v_aid text; v_snap jsonb; v_target_role text; v_target_banned boolean; n int; v_act text := p_action;
  v_ttype text; v_tuser text; v_prev text;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into th from threads where id = p_thread;
  if th.id is null then raise exception 'Thread not found.' using errcode = 'P0001'; end if;
  v_role := thread_mod_role(p_thread);
  if v_role is null then raise exception 'Thread mods only.' using errcode = 'P0001'; end if;
  if v_role <> 'admin' then
    select count(*) into n from moderation_actions where actor_id = uid and scope like 'thread:%' and created_at > now() - interval '1 hour';
    if n >= 120 then raise exception 'Too many mod actions this hour. Take a break and try again later.' using errcode = 'P0001'; end if;
  end if;
  if v_act = 'make_mod' then v_act := 'add_mod'; end if;

  if v_act in ('remove_post', 'restore_post', 'pin', 'unpin', 'pin_post', 'set_flair') or (v_act = 'dismiss_reports' and coalesce(nullif(v_value, ''), 'post') = 'post') then
    select * into p from posts where id = p_target and thread_id = p_thread;
    if p.id is null then raise exception 'That post isn''t in this Thread.' using errcode = 'P0001'; end if;
    v_ttype := 'post'; v_tuser := p.author_id;
  elsif v_act = 'remove_comment' or v_act = 'dismiss_reports' then
    select cm2.* into cm from comments cm2 join posts p2 on p2.id = cm2.post_id where cm2.id = p_target and p2.thread_id = p_thread;
    if cm.id is null then raise exception 'That comment isn''t in this Thread.' using errcode = 'P0001'; end if;
    v_ttype := 'comment'; v_tuser := cm.author_id;
  elsif v_act in ('ban', 'unban', 'add_mod', 'remove_mod') then
    if p_target is null or not exists (select 1 from profiles where id = p_target) then raise exception 'Member not found.' using errcode = 'P0001'; end if;
    v_ttype := 'user'; v_tuser := p_target;
    select role, banned into v_target_role, v_target_banned from thread_members where thread_id = p_thread and user_id = p_target;
  elsif v_act in ('set_rules', 'set_description') then
    v_ttype := 'thread';
  else
    raise exception 'Unknown action.' using errcode = 'P0001';
  end if;

  if v_act = 'remove_post' or v_act = 'remove_comment' then
    if length(v_reason) < 3 then raise exception 'Add a reason (the author sees it).' using errcode = 'P0001'; end if;
    if exists (select 1 from moderation_actions where target_type = v_ttype and target_id = p_target and snapshot is not null and reversed_at is null) then
      raise exception 'Already removed.' using errcode = 'P0001';
    end if;
    v_snap := mod_tombstone(v_ttype, p_target, 'Removed by t/' || th.slug || ' mods: ' || v_reason || '.');
    update reports set status = 'actioned', resolved_by = uid, resolved_at = now() where target_type = v_ttype and target_id = p_target and status = 'open';
    if v_tuser <> uid then
      insert into notifications(user_id, icon, text, href) values (v_tuser, 'shield',
        'A t/' || th.slug || ' mod removed your ' || v_ttype || ': ' || v_reason || '. You can appeal once.', '/appeals');
    end if;
  elsif v_act = 'restore_post' then
    select id into v_prev from moderation_actions
      where target_type = 'post' and target_id = p_target and snapshot is not null and reversed_at is null and scope = 'thread:' || p_thread
      order by created_at desc limit 1;
    if v_prev is null then raise exception 'Nothing to restore (only removals made in this Thread can be undone here).' using errcode = 'P0001'; end if;
    perform mod_reverse(v_prev, uid, coalesce(nullif(v_reason, ''), 'Restored by Thread mods'));
  elsif v_act = 'pin' or (v_act = 'pin_post' and not p.pinned) then
    v_act := 'pin';
    update posts set pinned = false where thread_id = p_thread and pinned and id <> p.id;
    update posts set pinned = true where id = p.id;
  elsif v_act = 'unpin' or v_act = 'pin_post' then
    v_act := 'unpin';
    update posts set pinned = false where id = p.id;
  elsif v_act = 'set_flair' then
    if length(v_value) > 24 then raise exception 'Flair is 24 characters max.' using errcode = 'P0001'; end if;
    perform check_content(v_value);
    update posts set flair = nullif(v_value, '') where id = p.id;
    v_reason := coalesce(nullif(v_value, ''), '(cleared)');
  elsif v_act = 'dismiss_reports' then
    update reports set status = 'dismissed', resolved_by = uid, resolved_at = now() where target_type = v_ttype and target_id = p_target and status = 'open';
  elsif v_act = 'ban' then
    if p_target = uid then raise exception 'You can''t ban yourself.' using errcode = 'P0001'; end if;
    if length(v_reason) < 3 then raise exception 'Add a reason (the member sees it).' using errcode = 'P0001'; end if;
    if v_target_role = 'owner' then raise exception 'The Thread owner can''t be banned here.' using errcode = 'P0001'; end if;
    if v_target_role = 'mod' and v_role not in ('owner', 'admin') then raise exception 'Only the owner can ban a mod.' using errcode = 'P0001'; end if;
    if exists (select 1 from profiles where id = p_target and is_admin) then raise exception 'Admins can''t be banned from Threads.' using errcode = 'P0001'; end if;
    if exists (select 1 from thread_bans where thread_id = p_thread and user_id = p_target) then raise exception 'Already banned.' using errcode = 'P0001'; end if;
    insert into thread_bans (thread_id, user_id, reason, banned_by, was_member)
      values (p_thread, p_target, v_reason, uid, v_target_role is not null and not coalesce(v_target_banned, false));
    insert into thread_members (thread_id, user_id, role, banned) values (p_thread, p_target, 'member', true)
      on conflict (thread_id, user_id) do update set banned = true, role = 'member';
    perform mod_recount_thread(p_thread);
    insert into notifications(user_id, icon, text, href) values (p_target, 'shield',
      'You were banned from t/' || th.slug || ': ' || v_reason || '. You can appeal once.', '/appeals');
  elsif v_act = 'unban' then
    if not exists (select 1 from thread_bans where thread_id = p_thread and user_id = p_target) then raise exception 'Not banned.' using errcode = 'P0001'; end if;
    perform mod_thread_unban(p_thread, p_target);
    -- the original ban no longer stands
    update moderation_actions set reversed_at = now(), reversed_by = uid, reverse_note = coalesce(nullif(v_reason, ''), 'Unbanned')
      where action = 'ban' and scope = 'thread:' || p_thread and target_user = p_target and reversed_at is null;
    insert into notifications(user_id, icon, text, href) values (p_target, 'shield', 'Your ban from t/' || th.slug || ' was lifted.', '/thread/' || p_thread);
  elsif v_act = 'add_mod' then
    if v_role not in ('owner', 'admin') then raise exception 'Only the Thread owner can add mods.' using errcode = 'P0001'; end if;
    if v_target_role is null or v_target_banned then raise exception 'Only members of the Thread can be mods. Ask them to join first.' using errcode = 'P0001'; end if;
    if v_target_role <> 'member' then raise exception 'Already a mod.' using errcode = 'P0001'; end if;
    select count(*) into n from thread_members where thread_id = p_thread and role = 'mod';
    if n >= 20 then raise exception 'A Thread can have 20 mods.' using errcode = 'P0001'; end if;
    update thread_members set role = 'mod' where thread_id = p_thread and user_id = p_target;
    insert into notifications(user_id, icon, text, href) values (p_target, 'shield', 'You''re now a mod of t/' || th.slug || '.', '/mod/thread/' || p_thread);
  elsif v_act = 'remove_mod' then
    if v_role not in ('owner', 'admin') and p_target <> uid then raise exception 'Only the Thread owner can remove mods.' using errcode = 'P0001'; end if;
    if v_target_role is distinct from 'mod' then raise exception 'Not a mod.' using errcode = 'P0001'; end if;
    update thread_members set role = 'member' where thread_id = p_thread and user_id = p_target;
    if p_target <> uid then
      insert into notifications(user_id, icon, text, href) values (p_target, 'shield', 'You''re no longer a mod of t/' || th.slug || '.', '/thread/' || p_thread);
    end if;
  elsif v_act = 'set_rules' then
    if length(v_value) > 2000 then raise exception 'Rules are 2,000 characters max.' using errcode = 'P0001'; end if;
    perform check_content(v_value);
    update threads set rules = v_value where id = p_thread;
    v_reason := left(v_value, 300);
  elsif v_act = 'set_description' then
    if length(v_value) > 300 then raise exception 'The description is 300 characters max.' using errcode = 'P0001'; end if;
    perform check_content(v_value);
    update threads set description = v_value where id = p_thread;
    v_reason := left(v_value, 300);
  end if;

  insert into moderation_actions (actor_id, target_type, target_id, target_user, action, reason, scope, snapshot)
    values (uid, v_ttype, coalesce(p_target, p_thread), case when v_tuser in ('system', 'bot') then null else v_tuser end, v_act, v_reason, 'thread:' || p_thread, v_snap)
    returning id into v_aid;
  return jsonb_build_object('action_id', v_aid);
end $$;

/** Everything the Thread mod page needs in one call: role, mods, bans, recent posts, open reports, mod log. */
create or replace function public.thread_mod_overview(p_thread text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_role text := thread_mod_role(p_thread); th threads;
begin
  select * into th from threads where id = p_thread;
  if th.id is null then raise exception 'Thread not found.' using errcode = 'P0001'; end if;
  if v_role is null then raise exception 'Thread mods only.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'role', v_role,
    'thread', jsonb_build_object('id', th.id, 'slug', th.slug, 'name', th.name, 'description', th.description, 'rules', th.rules,
                'member_count', th.member_count, 'created_by', th.created_by),
    'team', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'username', u.username, 'role', m.role) order by m.role desc, u.username)
              from thread_members m join profiles u on u.id = m.user_id
              where m.thread_id = p_thread and m.role in ('owner', 'mod') and not m.banned), '[]'::jsonb),
    'bans', coalesce((select jsonb_agg(jsonb_build_object('user_id', b.user_id, 'name', u.name, 'username', u.username, 'reason', b.reason,
                'created_at', b.created_at, 'banned_by', bb.name) order by b.created_at desc)
              from thread_bans b join profiles u on u.id = b.user_id left join profiles bb on bb.id = b.banned_by
              where b.thread_id = p_thread), '[]'::jsonb),
    'posts', coalesce((select jsonb_agg(x order by (x->>'pinned')::boolean desc, x->>'created_at' desc) from (
              select jsonb_build_object('id', p.id, 'title', p.title, 'body', left(p.body, 280), 'flair', p.flair, 'pinned', p.pinned,
                'author_id', p.author_id, 'author_name', u.name, 'author_username', u.username, 'created_at', p.created_at, 'score', p.score,
                'removed', exists (select 1 from moderation_actions ma where ma.target_type = 'post' and ma.target_id = p.id and ma.snapshot is not null and ma.reversed_at is null),
                'reports', (select count(*) from reports r where r.target_type = 'post' and r.target_id = p.id and r.status = 'open')) x
              from posts p left join profiles u on u.id = p.author_id
              where p.thread_id = p_thread order by p.pinned desc, p.created_at desc limit 60) q), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(x order by x->>'last_at' desc) from (
              select jsonb_build_object('target_type', g.target_type, 'target_id', g.target_id, 'count', g.n, 'last_at', g.last_at,
                'reasons', g.reasons, 'info', mod_target_info(g.target_type, g.target_id)) x
              from (
                select r.target_type, r.target_id, count(*) n, max(r.created_at) last_at, array_agg(distinct r.reason) reasons
                from reports r
                left join posts p on r.target_type = 'post' and p.id = r.target_id
                left join comments cm on r.target_type = 'comment' and cm.id = r.target_id
                left join posts pc on pc.id = cm.post_id
                where r.status = 'open' and r.target_type in ('post', 'comment') and coalesce(p.thread_id, pc.thread_id) = p_thread
                group by r.target_type, r.target_id
              ) g) q), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'action', a.action, 'reason', a.reason, 'target_type', a.target_type,
                'target_id', a.target_id, 'target_name', tu.name, 'actor_name', ac.name, 'created_at', a.created_at, 'reversed_at', a.reversed_at)
              order by a.created_at desc)
              from (select * from moderation_actions where scope = 'thread:' || p_thread order by created_at desc limit 60) a
              left join profiles tu on tu.id = a.target_user left join profiles ac on ac.id = a.actor_id), '[]'::jsonb)
  );
end $$;

/** Members of a Thread matching a name or @username (for adding mods / banning). Mods only. */
create or replace function public.thread_member_search(p_thread text, p_q text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q text := ltrim(lower(btrim(coalesce(p_q, ''))), '@');
begin
  if thread_mod_role(p_thread) is null then raise exception 'Thread mods only.' using errcode = 'P0001'; end if;
  if length(q) < 2 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'username', u.username, 'role', m.role, 'banned', m.banned))
    from (select * from thread_members where thread_id = p_thread) m join profiles u on u.id = m.user_id
    where lower(u.username) like '%' || q || '%' or lower(u.name) like '%' || q || '%'
    limit 20), '[]'::jsonb);
end $$;

/** Real "online" count for a Thread (B-15): members seen in the last 5 minutes who show their online status. */
create or replace function public.thread_online_count(p_thread text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from thread_members m join profiles p on p.id = m.user_id
  where m.thread_id = p_thread and not m.banned and p.show_online and p.last_seen_at > now() - interval '5 minutes'
$$;

-- ================================================================ grants
revoke all on function public.thread_mod_role(text) from public, anon;
revoke all on function public.mod_recount_thread(text) from public, anon, authenticated;
revoke all on function public.mod_opportunity_info(text) from public, anon, authenticated;
revoke all on function public.mod_set_opportunity_status(text, text[]) from public, anon, authenticated;
revoke all on function public.mod_target_info(text, text) from public, anon, authenticated;
revoke all on function public.mod_tombstone(text, text, text) from public, anon, authenticated;
revoke all on function public.mod_restore(text, text, jsonb) from public, anon, authenticated;
revoke all on function public.mod_thread_unban(text, text) from public, anon, authenticated;
revoke all on function public.mod_reverse(text, text, text) from public, anon, authenticated;
revoke all on function public.apply_strike(text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.mod_appealable(text) from public, anon;
revoke all on function public.guard_thread_member_ban() from public, anon;
revoke all on function public.guard_thread_ban_post() from public, anon, authenticated;
revoke all on function public.guard_thread_ban_comment() from public, anon, authenticated;
revoke all on function public.pin_report_open() from public, anon;
revoke all on function public.moderate(text, text, text, int, boolean) from public, anon;
revoke all on function public.admin_report_queue() from public, anon;
revoke all on function public.admin_stats() from public, anon;
revoke all on function public.admin_find_users(text) from public, anon;
revoke all on function public.admin_user_detail(text) from public, anon;
revoke all on function public.admin_user_action(text, text, text, int) from public, anon;
revoke all on function public.admin_audit_log(int, timestamptz, text) from public, anon;
revoke all on function public.my_moderation() from public, anon;
revoke all on function public.appeal(text, text) from public, anon;
revoke all on function public.admin_appeals(text) from public, anon;
revoke all on function public.admin_decide_appeal(text, text, text) from public, anon;
revoke all on function public.thread_mod_action(text, text, text, text, text) from public, anon;
revoke all on function public.thread_mod_overview(text) from public, anon;
revoke all on function public.thread_member_search(text, text) from public, anon;
revoke all on function public.thread_online_count(text) from public, anon;
revoke all on function public.moderation_queue() from public, anon;

grant execute on function
  public.thread_mod_role(text), public.mod_appealable(text), public.guard_thread_member_ban(), public.pin_report_open(),
  public.moderate(text, text, text, int, boolean), public.admin_report_queue(), public.admin_stats(), public.admin_find_users(text),
  public.admin_user_detail(text), public.admin_user_action(text, text, text, int), public.admin_audit_log(int, timestamptz, text),
  public.my_moderation(), public.appeal(text, text), public.admin_appeals(text), public.admin_decide_appeal(text, text, text),
  public.thread_mod_action(text, text, text, text, text), public.thread_mod_overview(text), public.thread_member_search(text, text),
  public.thread_online_count(text), public.moderation_queue()
to authenticated;
