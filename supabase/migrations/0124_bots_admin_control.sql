-- Admin micromanagement of the persona accounts (2026-12-18): read a bot's chats and reply as it, comment and post as
-- it instantly, edit its profile, list / delete its posts, start Pool chatter. Everything done "as" a bot is logged in
-- bot_outbox with meta.by_admin so the activity log shows it, and the bot won't also auto-reply to what you answered.

create or replace function public._bots_admin_check(p_bot text) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if not exists (select 1 from bot_accounts where user_id = p_bot) then raise exception 'Not a bot.' using errcode = 'P0001'; end if;
end $$;
revoke all on function public._bots_admin_check(text) from public, anon;

create or replace function public.admin_bots_chatter() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  perform public._bots_call('chatter');
end $$;

/** The bot's chats: DMs (with who), groups and the Pool, newest activity first. */
create or replace function public.admin_bot_chats(p_bot text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform _bots_admin_check(p_bot);
  return coalesce((select jsonb_agg(x order by (x ->> 'last_at') desc nulls last) from (
    select jsonb_build_object(
      'id', c.id, 'kind', c.kind,
      'title', case when c.kind = 'dm' then coalesce((select coalesce(nullif(p.name, ''), p.username) from conversation_members m join profiles p on p.id = m.user_id
                                                       where m.conversation_id = c.id and m.user_id <> p_bot limit 1), 'DM')
                    when c.kind = 'pool' then 'The Pool' else c.title end,
      'other', case when c.kind = 'dm' then (select m.user_id from conversation_members m where m.conversation_id = c.id and m.user_id <> p_bot limit 1) end,
      'last', (select left(coalesce(nullif(mm.body, ''), '[' || mm.type || ']'), 140) from messages mm where mm.conversation_id = c.id and mm.deleted_at is null order by mm.created_at desc limit 1),
      'last_from_bot', (select mm.sender_id = p_bot from messages mm where mm.conversation_id = c.id and mm.deleted_at is null order by mm.created_at desc limit 1),
      'last_at', (select max(mm.created_at) from messages mm where mm.conversation_id = c.id),
      'queued', (select count(*) from bot_outbox o where o.conversation_id = c.id and o.bot_id = p_bot and o.sent_at is null and not o.cancelled)) x
    from conversations c join conversation_members cm on cm.conversation_id = c.id and cm.user_id = p_bot
    where c.kind = 'dm' or c.kind = 'pool' or exists (select 1 from messages mm where mm.conversation_id = c.id and mm.sender_id = p_bot)
  ) t), '[]');
end $$;

create or replace function public.admin_bot_thread(p_bot text, p_conv text, p_limit int default 80) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform _bots_admin_check(p_bot);
  if not exists (select 1 from conversation_members where conversation_id = p_conv and user_id = p_bot) then
    raise exception 'The bot is not in this chat.' using errcode = 'P0001';
  end if;
  return coalesce((select jsonb_agg(x order by (x ->> 'at')) from (
    select jsonb_build_object('id', m.id, 'from', m.sender_id, 'mine', m.sender_id = p_bot, 'body', m.body, 'type', m.type, 'at', m.created_at,
      'deleted', m.deleted_at is not null, 'name', (select coalesce(nullif(p.name, ''), p.username) from profiles p where p.id = m.sender_id)) x
    from messages m where m.conversation_id = p_conv order by m.created_at desc limit least(greatest(coalesce(p_limit, 80), 1), 300)) t), '[]');
end $$;

/** Send a message as the bot right now (DM, group or Pool). Cancels its queued auto-reply in that chat. */
create or replace function public.admin_bot_send(p_bot text, p_conv text, p_body text, p_reply_to text default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare mid text; k text; last_human text;
begin
  perform _bots_admin_check(p_bot);
  if coalesce(trim(p_body), '') = '' then raise exception 'Write something.' using errcode = 'P0001'; end if;
  if not exists (select 1 from conversation_members where conversation_id = p_conv and user_id = p_bot) then
    raise exception 'The bot is not in this chat.' using errcode = 'P0001';
  end if;
  update conversation_members set accepted = true, last_read_at = now() where conversation_id = p_conv and user_id = p_bot;
  insert into messages (conversation_id, sender_id, type, body, reply_to_id) values (p_conv, p_bot, 'text', left(p_body, 4000), p_reply_to) returning id into mid;
  select case kind when 'dm' then 'dm' when 'pool' then 'pool' else 'chat' end into k from conversations where id = p_conv;
  update bot_outbox set cancelled = true where bot_id = p_bot and conversation_id = p_conv and sent_at is null;
  select id into last_human from messages where conversation_id = p_conv and sender_id <> p_bot order by created_at desc limit 1;
  if last_human is not null then
    insert into bot_handled (kind, ref, bot_id) values ('dm', last_human, p_bot), ('mention', last_human || ':' || p_bot, p_bot) on conflict do nothing;
  end if;
  insert into bot_outbox (bot_id, kind, conversation_id, body, meta, reply_to_id, send_at, sent_at, ref)
  values (p_bot, k, p_conv, left(p_body, 4000), '{"by_admin": true}', p_reply_to, now(), now(), mid);
  update bot_accounts set last_chat_at = now() where user_id = p_bot;
  update profiles set last_seen_at = now() where id = p_bot;
  return mid;
end $$;

/** Open (or find) a DM from the bot to a member and send the first message. */
create or replace function public.admin_bot_dm(p_bot text, p_user text, p_body text) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare cid text;
begin
  perform _bots_admin_check(p_bot);
  select c.id into cid from conversations c where c.kind = 'dm'
    and exists (select 1 from conversation_members where conversation_id = c.id and user_id = p_bot)
    and exists (select 1 from conversation_members where conversation_id = c.id and user_id = p_user) limit 1;
  if cid is null then
    insert into conversations (kind, title, emoji, created_by) values ('dm', 'DM', '', p_bot) returning id into cid;
    insert into conversation_members (conversation_id, user_id, accepted) values (cid, p_bot, true), (cid, p_user, are_friends(p_bot, p_user));
  end if;
  perform public.admin_bot_send(p_bot, cid, p_body, null);
  return cid;
end $$;

/** Post as the bot right now. */
create or replace function public.admin_bot_post(p_bot text, p_body text, p_link text default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare pid text;
begin
  perform _bots_admin_check(p_bot);
  if coalesce(trim(p_body), '') = '' then raise exception 'Write something.' using errcode = 'P0001'; end if;
  insert into posts (author_id, type, body, link) values (p_bot, case when nullif(trim(p_link), '') is not null then 'link' else 'text' end, left(p_body, 5000), nullif(trim(p_link), ''))
  returning id into pid;
  insert into bot_outbox (bot_id, kind, body, meta, send_at, sent_at, ref) values (p_bot, 'post', p_body, '{"by_admin": true}', now(), now(), pid);
  update bot_accounts set last_post_at = now() where user_id = p_bot;
  return pid;
end $$;

/** Comment (or reply to a comment) as the bot right now. */
create or replace function public.admin_bot_comment(p_bot text, p_post text, p_body text, p_parent text default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare cid text;
begin
  perform _bots_admin_check(p_bot);
  if coalesce(trim(p_body), '') = '' then raise exception 'Write something.' using errcode = 'P0001'; end if;
  insert into comments (post_id, author_id, parent_id, body) values (p_post, p_bot, p_parent, left(p_body, 2000)) returning id into cid;
  if p_parent is not null then insert into bot_handled (kind, ref, bot_id) values ('comment', p_parent, p_bot) on conflict do nothing; end if;
  insert into bot_outbox (bot_id, kind, post_id, body, meta, send_at, sent_at, ref) values (p_bot, 'comment', p_post, p_body, jsonb_build_object('by_admin', true, 'parent', p_parent), now(), now(), cid);
  return cid;
end $$;

/** The bot's posts with their comments (to reply to or delete). */
create or replace function public.admin_bot_posts(p_bot text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform _bots_admin_check(p_bot);
  return coalesce((select jsonb_agg(x order by (x ->> 'at') desc) from (
    select jsonb_build_object('id', p.id, 'type', p.type, 'body', p.body, 'code', p.code, 'link', p.link, 'at', p.created_at,
      'comments', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'at', c.created_at, 'mine', c.author_id = p_bot, 'parent', c.parent_id,
          'name', (select coalesce(nullif(u.name, ''), u.username) from profiles u where u.id = c.author_id)) order by c.created_at)
        from comments c where c.post_id = p.id), '[]')) x
    from posts p where p.author_id = p_bot order by p.created_at desc limit 60) t), '[]');
end $$;

create or replace function public.admin_bot_delete(p_bot text, p_kind text, p_id text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform _bots_admin_check(p_bot);
  if p_kind = 'post' then delete from posts where id = p_id and author_id = p_bot;
  elsif p_kind = 'comment' then delete from comments where id = p_id and author_id = p_bot;
  elsif p_kind = 'message' then update messages set deleted_at = now() where id = p_id and sender_id = p_bot;
  else raise exception 'Unknown kind.' using errcode = 'P0001';
  end if;
end $$;

/** Edit the bot's public profile. */
create or replace function public.admin_bot_profile(p_bot text, p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform _bots_admin_check(p_bot);
  update profiles set
    name = coalesce(nullif(trim(p ->> 'name'), ''), name),
    bio = coalesce(p ->> 'bio', bio),
    city = coalesce(p ->> 'city', city),
    role = coalesce(p ->> 'role', role),
    grad_year = coalesce((p ->> 'grad_year')::int, grad_year)
  where id = p_bot;
end $$;

/** Forget everything queued for a bot, or clear its memory. */
create or replace function public.admin_bot_clear(p_bot text, p_what text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform _bots_admin_check(p_bot);
  if p_what = 'queue' then update bot_outbox set cancelled = true where bot_id = p_bot and sent_at is null;
  elsif p_what = 'memory' then delete from bot_memory where bot_id = p_bot;
  end if;
end $$;

-- admin_bots: include profile fields for editing.
create or replace function public.admin_bots() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'settings', (select jsonb_object_agg(key, value) from bot_settings),
    'bots', coalesce((select jsonb_agg(jsonb_build_object(
        'id', b.user_id, 'name', p.name, 'username', p.username, 'avatar_path', p.avatar_path, 'enabled', b.enabled,
        'bio', p.bio, 'city', p.city, 'role', p.role, 'grad_year', p.grad_year, 'busy_until', b.busy_until,
        'posts_per_day', b.posts_per_day, 'persona', b.persona, 'last_post_at', b.last_post_at, 'last_chat_at', b.last_chat_at,
        'followers', (select count(*) from follows f where f.following_id = b.user_id),
        'posts_today', (select count(*) from bot_outbox o where o.bot_id = b.user_id and o.kind = 'post' and o.sent_at > now() - interval '24 hours'),
        'messages_today', (select count(*) from bot_outbox o where o.bot_id = b.user_id and o.kind in ('pool', 'chat', 'dm') and o.sent_at > now() - interval '24 hours'),
        'queued', (select count(*) from bot_outbox o where o.bot_id = b.user_id and o.sent_at is null and not o.cancelled),
        'dms', (select count(*) from conversation_members cm join conversations c on c.id = cm.conversation_id and c.kind = 'dm' where cm.user_id = b.user_id))
      order by p.name) from bot_accounts b join profiles p on p.id = b.user_id), '[]'),
    'ideas', (select count(*) from bot_ideas where used_at is null),
    'errors', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'bot', p.name, 'kind', o.kind, 'error', o.error, 'at', o.created_at) order by o.id desc)
                        from (select * from bot_outbox where error is not null and created_at > now() - interval '3 days' order by id desc limit 10) o join profiles p on p.id = o.bot_id), '[]'));
end $$;

grant execute on function public.admin_bots_chatter() to authenticated;
grant execute on function public.admin_bot_chats(text) to authenticated;
grant execute on function public.admin_bot_thread(text, text, int) to authenticated;
grant execute on function public.admin_bot_send(text, text, text, text) to authenticated;
grant execute on function public.admin_bot_dm(text, text, text) to authenticated;
grant execute on function public.admin_bot_post(text, text, text) to authenticated;
grant execute on function public.admin_bot_comment(text, text, text, text) to authenticated;
grant execute on function public.admin_bot_posts(text) to authenticated;
grant execute on function public.admin_bot_delete(text, text, text) to authenticated;
grant execute on function public.admin_bot_profile(text, jsonb) to authenticated;
grant execute on function public.admin_bot_clear(text, text) to authenticated;
