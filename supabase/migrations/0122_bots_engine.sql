-- Bots engine helpers (2026-12-18). Service-only functions the "bots" Edge Function calls each tick.
--  * _bots_inbox(): everything the bots should react to — new followers to follow back, pending friend requests,
--    unanswered DMs, @mentions / replies to a bot in chats and the Pool, comments on bot posts — minus what's already
--    handled or queued. Also Pool activity and re-engagement candidates.

create or replace function public._bots_inbox() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with bots as (
    select b.user_id, p.username, p.name from bot_accounts b join profiles p on p.id = b.user_id where b.enabled
  )
  select jsonb_build_object(
    'follows', coalesce((select jsonb_agg(jsonb_build_object('bot', f.following_id, 'user', f.follower_id))
      from follows f join bots b on b.user_id = f.following_id
      where f.created_at > now() - interval '3 days'
        and f.follower_id not in (select user_id from bots)
        and not exists (select 1 from follows r where r.follower_id = f.following_id and r.following_id = f.follower_id)
        and not exists (select 1 from bot_handled h where h.kind = 'follow' and h.ref = f.follower_id || ':' || f.following_id)), '[]'),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('bot', fr.addressee_id, 'user', fr.requester_id))
      from friendships fr join bots b on b.user_id = fr.addressee_id
      where fr.status = 'pending'
        and not exists (select 1 from bot_handled h where h.kind = 'friend' and h.ref = fr.requester_id || ':' || fr.addressee_id)), '[]'),
    'dms', coalesce((select jsonb_agg(x) from (
      select distinct on (m.conversation_id, cm.user_id) jsonb_build_object('bot', cm.user_id, 'conv', m.conversation_id, 'msg', m.id, 'user', m.sender_id) x
      from conversation_members cm
      join bots b on b.user_id = cm.user_id
      join conversations c on c.id = cm.conversation_id and c.kind = 'dm'
      join lateral (select * from messages mm where mm.conversation_id = c.id and mm.deleted_at is null order by mm.created_at desc limit 1) m on true
      where m.sender_id <> cm.user_id and m.sender_id not in (select user_id from bots) and m.sender_id not in ('system', 'bot')
        and m.created_at > now() - interval '2 days'
        and not exists (select 1 from bot_handled h where h.kind = 'dm' and h.ref = m.id)
        and not exists (select 1 from bot_outbox o where o.conversation_id = c.id and o.bot_id = cm.user_id and o.sent_at is null and not o.cancelled)
      order by m.conversation_id, cm.user_id) t), '[]'),
    'mentions', coalesce((select jsonb_agg(jsonb_build_object('bot', b.user_id, 'conv', m.conversation_id, 'msg', m.id, 'user', m.sender_id, 'kind', c.kind))
      from messages m
      join conversations c on c.id = m.conversation_id and c.kind <> 'dm'
      join bots b on (
            m.body ~* ('@' || regexp_replace(b.username, '([.])', '\\\1', 'g') || '(?![a-z0-9_.])')
         or exists (select 1 from messages q where q.id = coalesce(m.reply_to_id, m.parent_id) and q.sender_id = b.user_id))
      where m.created_at > now() - interval '3 hours' and m.deleted_at is null
        and m.sender_id not in (select user_id from bots) and m.sender_id not in ('system', 'bot')
        and exists (select 1 from conversation_members cm where cm.conversation_id = m.conversation_id and cm.user_id = b.user_id)
        and not exists (select 1 from bot_handled h where h.kind = 'mention' and h.ref = m.id || ':' || b.user_id)), '[]'),
    'comments', coalesce((select jsonb_agg(jsonb_build_object('bot', p.author_id, 'post', p.id, 'comment', cm.id, 'user', cm.author_id))
      from comments cm join posts p on p.id = cm.post_id join bots b on b.user_id = p.author_id
      where cm.created_at > now() - interval '12 hours'
        and cm.author_id not in (select user_id from bots)
        and not exists (select 1 from bot_handled h where h.kind = 'comment' and h.ref = cm.id)), '[]'),
    'pool_last', (select max(created_at) from messages where conversation_id = 'pool' and deleted_at is null),
    'pool_pending', (select count(*) from bot_outbox where kind = 'pool' and sent_at is null and not cancelled),
    'chatter_today', (select count(distinct meta ->> 'session') from bot_outbox where kind = 'pool' and meta ? 'session' and created_at > now() - interval '24 hours'),
    'reengaged_today', (select count(*) from bot_outbox where meta ? 'reengage' and created_at > now() - interval '24 hours'),
    'reengage', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'name', p.name, 'role', p.role, 'stack', p.stack))
      from (select p.* from profiles p
            join conversation_members cm on cm.conversation_id = 'pool' and cm.user_id = p.id
            where p.id not in (select user_id from bots) and not p.banned and p.username <> ''
              and p.last_seen_at between now() - interval '30 days' and now() - interval '3 days'
              and not exists (select 1 from bot_outbox o where o.target_user = p.id and o.meta ? 'reengage' and o.created_at > now() - interval '7 days')
            order by random() limit 3) p), '[]'),
    'post_targets', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'author', p.author_id))
      from (select p.* from posts p
            where p.created_at > now() - interval '8 hours' and p.author_id not in (select user_id from bots)
              and (select count(*) from comments c where c.post_id = p.id) < 4
              and not exists (select 1 from comments c where c.post_id = p.id and c.author_id in (select user_id from bots))
              and not exists (select 1 from bot_outbox o where o.post_id = p.id)
            order by random() limit 2) p), '[]')
  )
$$;
revoke all on function public._bots_inbox() from public, anon, authenticated;

/** Mark many items handled at once: [{kind, ref, bot}] */
create or replace function public._bots_mark(p_items jsonb) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into bot_handled (kind, ref, bot_id)
  select i ->> 'kind', i ->> 'ref', i ->> 'bot' from jsonb_array_elements(p_items) i
  on conflict do nothing
$$;
revoke all on function public._bots_mark(jsonb) from public, anon, authenticated;

/** Accept a friend request as a bot (mirrors respond_friend_request, which needs auth.uid()). */
create or replace function public._bots_accept_friend(p_bot text, p_from text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare who text;
begin
  update friendships set status = 'accepted', responded_at = now()
    where requester_id = p_from and addressee_id = p_bot and status = 'pending';
  if found then
    select name into who from profiles where id = p_bot;
    insert into notifications(user_id, icon, text, href) values (p_from, 'user-check', who || ' accepted your friend request.', '/profile/' || p_bot);
  end if;
end $$;
revoke all on function public._bots_accept_friend(text, text) from public, anon, authenticated;

-- Bot replies count as "seen": keep presence fresh while a bot is active.
create or replace function public._bots_touch(p_bot text) returns void
language sql security definer set search_path = public, pg_temp as $$
  update profiles set last_seen_at = now(), last_active_date = (now() at time zone 'Asia/Kolkata')::date where id = p_bot
$$;
revoke all on function public._bots_touch(text) from public, anon, authenticated;
