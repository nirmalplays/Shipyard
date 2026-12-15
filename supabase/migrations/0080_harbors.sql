-- Rename the product word "Thread(s)" to "Harbor(s)" in messages people see (Meta owns the Threads name).
-- Only text inside string literals changes; tables, columns, routes and logic keep their internal "thread" names.

CREATE OR REPLACE FUNCTION public.guard_thread_member_ban()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if current_user <> 'authenticated' then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.banned then raise exception 'You''re banned from this Harbor.' using errcode = 'P0001'; end if;
    return old;
  end if;
  if exists (select 1 from thread_bans where thread_id = new.thread_id and user_id = new.user_id) then
    raise exception 'You''re banned from this Harbor.' using errcode = 'P0001';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.thread_mod_overview(p_thread text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_role text := thread_mod_role(p_thread); th threads;
begin
  select * into th from threads where id = p_thread;
  if th.id is null then raise exception 'Harbor not found.' using errcode = 'P0001'; end if;
  if v_role is null then raise exception 'Harbor mods only.' using errcode = 'P0001'; end if;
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
end $function$;

CREATE OR REPLACE FUNCTION public.posts_server_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  new.score := 0; new.pinned := false; new.saves := 0; new.is_anonymous := false;
  new.reactions := '{"fire":[],"ship":[],"mind":[],"helpful":[]}';
  new.created_at := now();
  if new.thread_id is not null and not exists (
    select 1 from thread_members m where m.thread_id = new.thread_id and m.user_id = new.author_id and not m.banned) then
    raise exception 'Join this Harbor to post in it.' using errcode = 'P0001';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public._official_thread_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if old.official and coalesce(auth.uid()::text, '') <> coalesce(_official_owner(), '') and not is_admin()
     and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'Official Harbors can only be removed by Shipyard.' using errcode = 'P0001';
  end if;
  return old;
end $function$;

CREATE OR REPLACE FUNCTION public.set_thread_category(p_thread text, p_category text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid text := auth.uid()::text; r text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_category not in ('career', 'interviews', 'stacks', 'learning', 'build', 'freelance', 'campus', 'city', 'offtopic', 'general') then
    raise exception 'Pick one of the listed categories.' using errcode = 'P0001';
  end if;
  select role into r from thread_members where thread_id = p_thread and user_id = uid and not banned;
  if coalesce(r, '') not in ('owner', 'mod') and not is_admin() then raise exception 'Harbor owners and mods only.' using errcode = 'P0001'; end if;
  update threads set category = p_category where id = p_thread;
end $function$;

CREATE OR REPLACE FUNCTION public.guard_post_thread()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.thread_id is not null and exists (select 1 from thread_members where thread_id = new.thread_id and user_id = new.author_id and banned) then
    raise exception 'You''re banned from this Harbor.' using errcode = 'P0001';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.guard_thread_ban_comment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if exists (select 1 from posts p join thread_bans b on b.thread_id = p.thread_id where p.id = new.post_id and b.user_id = new.author_id) then
    raise exception 'You''re banned from this Harbor.' using errcode = 'P0001';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.mod_target_info(p_type text, p_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
        'context', 'Harbor', 'href', '/thread/' || t.id)
      into v from threads t where t.id = p_id;
  elsif p_type = 'opportunity' then
    o := mod_opportunity_info(p_id);
    if o is not null then
      v := jsonb_build_object('author', o->>'author', 'title', o->>'title', 'preview', o->>'body',
        'context', coalesce(nullif(o->>'org', ''), 'Opportunity'), 'href', '/opportunities/' || p_id, 'status', o->>'status');
    end if;
  elsif p_type = 'vault_entry' then
    select jsonb_build_object('author', ve.author_id, 'title', ve.company || ' · ' || ve.role,
        'preview', left(coalesce(nullif(ve.tips, ''), ve.rounds::text), 400),
        'context', 'Interview Vault' || case when ve.is_anonymous then ' (posted anonymously)' else '' end,
        'href', '/career/vault')
      into v from vault_entries ve where ve.id = p_id;
  end if;
  return coalesce(v, jsonb_build_object('author', null, 'title', null, 'preview', '[deleted]', 'context', p_type, 'href', null, 'missing', true));
end $function$;

CREATE OR REPLACE FUNCTION public.thread_member_search(p_thread text, p_q text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare q text := ltrim(lower(btrim(coalesce(p_q, ''))), '@');
begin
  if thread_mod_role(p_thread) is null then raise exception 'Harbor mods only.' using errcode = 'P0001'; end if;
  if length(q) < 2 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'username', u.username, 'role', m.role, 'banned', m.banned))
    from (select * from thread_members where thread_id = p_thread) m join profiles u on u.id = m.user_id
    where lower(u.username) like '%' || q || '%' or lower(u.name) like '%' || q || '%'
    limit 20), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION public.guard_thread_ban_post()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.thread_id is not null and exists (select 1 from thread_bans where thread_id = new.thread_id and user_id = new.author_id) then
    raise exception 'You''re banned from this Harbor.' using errcode = 'P0001';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.my_moderation()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
          'where', case when a.scope like 'thread:%' then coalesce('t/' || t.slug, 'a Harbor') when a.scope like 'chat:%' then 'a chat' else 'Shipyard' end,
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
end $function$;

CREATE OR REPLACE FUNCTION public.create_thread(p_slug text, p_name text, p_description text, p_rules text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid text := auth.uid()::text; p profiles; tid text; n int;
begin
  select * into p from profiles where id = uid;
  if p.created_at > now() - interval '24 hours' then raise exception 'Accounts can create Harbors after their first 24 hours.' using errcode = 'P0001'; end if;
  select count(*) into n from threads where created_by = uid and created_at > now() - interval '1 day';
  if n >= 3 then raise exception 'You can create 3 Harbors a day.' using errcode = 'P0001'; end if;
  perform check_content(p_name); perform check_content(p_description); perform check_content(p_rules);
  insert into threads (slug, name, description, rules, created_by) values (p_slug, p_name, p_description, p_rules, uid) returning id into tid;
  insert into thread_members (thread_id, user_id, role) values (tid, uid, 'owner');
  return tid;
exception when unique_violation then
  raise exception 't/% already exists.', p_slug using errcode = 'P0001';
end $function$;

CREATE OR REPLACE FUNCTION public.thread_mod_action(p_thread text, p_action text, p_target text DEFAULT NULL::text, p_reason text DEFAULT NULL::text, p_value text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid text := auth.uid()::text; v_role text; th threads; p posts; cm comments; v_reason text := left(btrim(coalesce(p_reason, '')), 300);
  v_value text := btrim(coalesce(p_value, '')); v_aid text; v_snap jsonb; v_target_role text; v_target_banned boolean; n int; v_act text := p_action;
  v_ttype text; v_tuser text; v_prev text;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  select * into th from threads where id = p_thread;
  if th.id is null then raise exception 'Harbor not found.' using errcode = 'P0001'; end if;
  v_role := thread_mod_role(p_thread);
  if v_role is null then raise exception 'Harbor mods only.' using errcode = 'P0001'; end if;
  if v_role <> 'admin' then
    select count(*) into n from moderation_actions where actor_id = uid and scope like 'thread:%' and created_at > now() - interval '1 hour';
    if n >= 120 then raise exception 'Too many mod actions this hour. Take a break and try again later.' using errcode = 'P0001'; end if;
  end if;
  if v_act = 'make_mod' then v_act := 'add_mod'; end if;

  if v_act in ('remove_post', 'restore_post', 'pin', 'unpin', 'pin_post', 'set_flair') or (v_act = 'dismiss_reports' and coalesce(nullif(v_value, ''), 'post') = 'post') then
    select * into p from posts where id = p_target and thread_id = p_thread;
    if p.id is null then raise exception 'That post isn''t in this Harbor.' using errcode = 'P0001'; end if;
    v_ttype := 'post'; v_tuser := p.author_id;
  elsif v_act = 'remove_comment' or v_act = 'dismiss_reports' then
    select cm2.* into cm from comments cm2 join posts p2 on p2.id = cm2.post_id where cm2.id = p_target and p2.thread_id = p_thread;
    if cm.id is null then raise exception 'That comment isn''t in this Harbor.' using errcode = 'P0001'; end if;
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
    if v_prev is null then raise exception 'Nothing to restore (only removals made in this Harbor can be undone here).' using errcode = 'P0001'; end if;
    perform mod_reverse(v_prev, uid, coalesce(nullif(v_reason, ''), 'Restored by Harbor mods'));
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
    if v_target_role = 'owner' then raise exception 'The Harbor owner can''t be banned here.' using errcode = 'P0001'; end if;
    if v_target_role = 'mod' and v_role not in ('owner', 'admin') then raise exception 'Only the owner can ban a mod.' using errcode = 'P0001'; end if;
    if exists (select 1 from profiles where id = p_target and is_admin) then raise exception 'Admins can''t be banned from Harbors.' using errcode = 'P0001'; end if;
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
    if v_role not in ('owner', 'admin') then raise exception 'Only the Harbor owner can add mods.' using errcode = 'P0001'; end if;
    if v_target_role is null or v_target_banned then raise exception 'Only members of the Harbor can be mods. Ask them to join first.' using errcode = 'P0001'; end if;
    if v_target_role <> 'member' then raise exception 'Already a mod.' using errcode = 'P0001'; end if;
    select count(*) into n from thread_members where thread_id = p_thread and role = 'mod';
    if n >= 20 then raise exception 'A Harbor can have 20 mods.' using errcode = 'P0001'; end if;
    update thread_members set role = 'mod' where thread_id = p_thread and user_id = p_target;
    insert into notifications(user_id, icon, text, href) values (p_target, 'shield', 'You''re now a mod of t/' || th.slug || '.', '/mod/thread/' || p_thread);
  elsif v_act = 'remove_mod' then
    if v_role not in ('owner', 'admin') and p_target <> uid then raise exception 'Only the Harbor owner can remove mods.' using errcode = 'P0001'; end if;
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
end $function$;

