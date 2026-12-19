-- Bots admin: a quality strip (how the bots are writing today and this week), and life updates once a month that an
-- admin approves. Drafts are bot_memory rows of kind 'core_draft'; nothing a bot says can use one until it's approved.

create or replace function public.admin_bots_quality() returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return (
    with span(key, since) as (
      values ('today', date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'), ('week', now() - interval '7 days')
    ), rows as (
      select s.key, o.kind, trim(o.body) as body, o.error, o.meta, o.ref is not null as went
      from span s join bot_outbox o on o.sent_at >= s.since and not o.cancelled and o.kind in ('post', 'pool', 'dm', 'chat', 'comment')
    ), rules as (
      select r.key, regexp_replace(n, '\s*[(:;."].*$', '') as rule, count(*) as n
      from rows r cross join lateral jsonb_array_elements_text(case when jsonb_typeof(r.meta->'slop') = 'array' then r.meta->'slop' else '[]' end) n
      group by 1, 2
    )
    select jsonb_object_agg(s.key, (
      select jsonb_build_object(
        'posts', count(*) filter (where kind = 'post' and went),
        'posts_question', count(*) filter (where kind = 'post' and went and body ~ '\?\s*$'),
        'posts_words', round(avg(array_length(regexp_split_to_array(body, '\s+'), 1)) filter (where kind = 'post' and went and body <> ''), 1),
        'posts_emoji', count(*) filter (where kind = 'post' and went and body ~ '[\U0001F300-\U0001FAFF\u2600-\u27BF]'),
        'posts_skipped', count(*) filter (where kind = 'post' and not went),
        'chats', count(*) filter (where kind <> 'post' and went),
        'chats_question', count(*) filter (where kind <> 'post' and went and body ~ '\?\s*$'),
        'chats_words', round(avg(array_length(regexp_split_to_array(body, '\s+'), 1)) filter (where kind <> 'post' and went and body <> ''), 1),
        'chats_emoji', count(*) filter (where kind <> 'post' and went and body ~ '[\U0001F300-\U0001FAFF\u2600-\u27BF]'),
        'chats_skipped', count(*) filter (where kind <> 'post' and not went and meta ? 'skip'),
        'rules', coalesce((select jsonb_agg(jsonb_build_object('rule', x.rule, 'n', x.n) order by x.n desc) from (select * from rules u where u.key = s.key order by u.n desc limit 6) x), '[]')
      ) from rows r where r.key = s.key)) from span s);
end $function$;

-- Archived backstories (core_old) stay out of the list; the kind, facet and expiry are new.
create or replace function public.admin_bot_memory(p_bot text) returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'fact', m.fact, 'at', m.created_at, 'kind', m.kind, 'facet', m.facet, 'until', m.valid_until,
      'about', (select coalesce(nullif(p.name, ''), p.username) from profiles p where p.id = m.about_user)) order by m.id desc)
    from (select * from bot_memory where bot_id = p_bot and kind not in ('core_old', 'core_draft') order by id desc limit 300) m), '[]');
end $function$;

create or replace function public.admin_bot_drafts() returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'bot_id', m.bot_id, 'bot', p.name, 'fact', m.fact, 'until', m.valid_until) order by p.name, m.id)
    from bot_memory m join profiles p on p.id = m.bot_id where m.kind = 'core_draft'), '[]');
end $function$;

-- Approve: the drafts become the bot's month, and last month's facts stop being used. Otherwise the drafts are dropped.
create or replace function public.admin_bot_drafts_decide(p_ids bigint[], p_ok boolean) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if not coalesce(p_ok, false) then
    delete from bot_memory where id = any(p_ids) and kind = 'core_draft';
    return;
  end if;
  update bot_memory old set valid_until = now()
    from (select bot_id, min(created_at) as at from bot_memory where id = any(p_ids) and kind = 'core_draft' group by bot_id) d
    where old.bot_id = d.bot_id and old.kind = 'core' and old.facet = 'this_month' and old.created_at < d.at
      and (old.valid_until is null or old.valid_until > now());
  update bot_memory set kind = 'core' where id = any(p_ids) and kind = 'core_draft';
end $function$;

create or replace function public.admin_bots_month() returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  perform public._bots_call('month_now');
end $function$;

revoke all on function public.admin_bots_quality(), public.admin_bot_drafts(), public.admin_bot_drafts_decide(bigint[], boolean), public.admin_bots_month() from public, anon;
grant execute on function public.admin_bots_quality(), public.admin_bot_drafts(), public.admin_bot_drafts_decide(bigint[], boolean), public.admin_bots_month() to authenticated;

-- 9:00 to 9:50 IST on the 3rd: each run drafts the bots that don't have this month's facts yet.
select cron.schedule('shipyard-bots-month', '30-59/10 3 3 * *', $c$select public._bots_call('month')$c$);
