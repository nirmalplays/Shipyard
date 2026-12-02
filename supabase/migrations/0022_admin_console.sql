-- 0022: Admin dashboard numbers and lists. Admins only. Idempotent.

/** Live platform numbers for the admin Overview tab (all counted from real rows). */
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'members',          (select count(*) from profiles where not is_seed),
    'new_today',        (select count(*) from profiles where not is_seed and created_at > now() - interval '24 hours'),
    'new_week',         (select count(*) from profiles where not is_seed and created_at > now() - interval '7 days'),
    'active_today',     (select count(*) from presence where last_seen_at > now() - interval '24 hours'),
    'online_now',       (select count(*) from presence where last_seen_at > now() - interval '5 minutes'),
    'posts_today',      (select count(*) from posts where created_at > now() - interval '24 hours'),
    'messages_today',   (select count(*) from messages where created_at > now() - interval '24 hours' and sender_id not in ('system', 'bot')),
    'stories_live',     (select count(*) from stories where expires_at > now()),
    'calls_today',      (select count(*) from calls where created_at > now() - interval '24 hours'),
    'opportunities_open', (select count(*) from opportunities where status = 'open'),
    'opportunities_review', (select count(*) from opportunities where status = 'review'),
    'threads',          (select count(*) from threads),
    'learning_pods',    (select count(*) from learning_pods),
    'announcements',    (select count(*) from posts where id like 'ann\_%' and pinned)
  );
end $$;

/** Recent official announcements (pinned or not) for the Announce tab. */
create or replace function public.admin_announcements() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'title', title, 'body', body, 'flair', flair, 'link', link,
      'pinned', pinned, 'created_at', created_at) order by created_at desc)
    from (select * from posts where id like 'ann\_%' order by created_at desc limit 50) a), '[]');
end $$;

revoke execute on function public.admin_overview(), public.admin_announcements() from public, anon;
grant execute on function public.admin_overview(), public.admin_announcements() to authenticated;
