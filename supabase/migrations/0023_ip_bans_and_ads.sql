-- 0023: Network (IP) bans and sponsored / collab ads. Everything is data managed from the admin website: no code
-- change is needed to ban a network or run an ad. Idempotent.

-- ================================================================ IP addresses and bans
/** Caller's public IP as seen by the API gateway (first hop of X-Forwarded-For). Null outside API requests. */
create or replace function public._client_ip() returns text
language plpgsql stable as $$
declare h json; ip text;
begin
  begin
    h := current_setting('request.headers', true)::json;
  exception when others then return null;
  end;
  if h is null then return null; end if;
  ip := coalesce(h->>'cf-connecting-ip', split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1), h->>'x-real-ip');
  ip := nullif(trim(ip), '');
  return ip;
end $$;

create table if not exists public.member_ips (
  user_id    text not null references public.profiles(id) on delete cascade,
  ip         text not null,
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now(),
  hits       int not null default 1,
  primary key (user_id, ip)
);
create index if not exists member_ips_ip on public.member_ips (ip);
create table if not exists public.banned_ips (
  ip         text primary key,
  reason     text not null default '',
  banned_by  text references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);
alter table public.member_ips enable row level security;   -- no policies: admin RPCs only
alter table public.banned_ips enable row level security;

/** Privileged part of the IP guard: refuse banned networks, remember the member's IP. */
drop function if exists public._ip_check(text, text);
create or replace function public._ip_check() returns void
language plpgsql security definer set search_path = public as $$
declare p_uid text := auth.uid()::text; p_ip text := public._client_ip();
begin
  if p_ip is null then return; end if;
  if exists (select 1 from banned_ips b where b.ip = p_ip and (b.expires_at is null or b.expires_at > now())) then
    raise exception 'Access from your network has been blocked for breaking the Community Guidelines.' using errcode = 'P0001';
  end if;
  if p_uid is not null and exists (select 1 from profiles where id = p_uid) then
    insert into member_ips (user_id, ip) values (p_uid, p_ip)
      on conflict (user_id, ip) do update set last_seen = now(), hits = member_ips.hits + 1;
  end if;
end $$;

/** Runs as the caller (not definer) so it can tell app requests apart from server jobs and admin scripts. */
create or replace function public.ip_guard() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' then
    perform public._ip_check();
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['profiles', 'posts', 'comments', 'messages', 'stories', 'wins'] loop
    execute format('drop trigger if exists zz_ip_guard on public.%I', t);
    execute format('create trigger zz_ip_guard before insert on public.%I for each row execute function public.ip_guard()', t);
  end loop;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'opportunities') then
    execute 'drop trigger if exists zz_ip_guard on public.opportunities';
    execute 'create trigger zz_ip_guard before insert on public.opportunities for each row execute function public.ip_guard()';
  end if;
end $$;

/** Admin: the networks a member has used (newest first) and who else shares each one. */
create or replace function public.admin_member_ips(p_user text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('ip', m.ip, 'first_seen', m.first_seen, 'last_seen', m.last_seen, 'hits', m.hits,
      'banned', exists (select 1 from banned_ips b where b.ip = m.ip and (b.expires_at is null or b.expires_at > now())),
      'shared_with', (select count(distinct x.user_id) from member_ips x where x.ip = m.ip and x.user_id <> p_user)) order by m.last_seen desc)
    from member_ips m where m.user_id = p_user), '[]');
end $$;

create or replace function public.admin_ban_ip(p_ip text, p_reason text, p_days int default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if coalesce(trim(p_ip), '') = '' then raise exception 'Enter an IP address.' using errcode = 'P0001'; end if;
  insert into banned_ips (ip, reason, banned_by, expires_at)
    values (trim(p_ip), coalesce(p_reason, ''), auth.uid()::text, case when p_days is null then null else now() + make_interval(days => p_days) end)
    on conflict (ip) do update set reason = excluded.reason, banned_by = excluded.banned_by, created_at = now(), expires_at = excluded.expires_at;
  begin   -- audit log entry; never undo the ban if the log shape differs
    insert into moderation_actions (actor_id, action, target_type, target_id, reason, scope)
      values (auth.uid()::text, 'ip_ban', 'ip', trim(p_ip), coalesce(p_reason, ''), 'platform');
  exception when others then null;
  end;
end $$;

create or replace function public.admin_unban_ip(p_ip text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  delete from banned_ips where ip = trim(p_ip);
end $$;

create or replace function public.admin_banned_ips() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('ip', b.ip, 'reason', b.reason, 'created_at', b.created_at, 'expires_at', b.expires_at,
      'members', (select count(distinct user_id) from member_ips m where m.ip = b.ip)) order by b.created_at desc)
    from banned_ips b), '[]');
end $$;

-- ================================================================ sponsored and collab ads
create table if not exists public.ad_campaigns (
  id              uuid primary key default gen_random_uuid(),
  advertiser      text not null,
  advertiser_url  text,
  partner_user_id text references public.profiles(id) on delete set null,   -- collab: "Acme with @creator"
  headline        text not null,
  body            text not null default '',
  media_path      text,
  cta_label       text not null default 'Learn more',
  cta_url         text,
  target_stacks   text[] not null default '{}',
  target_cities   text[] not null default '{}',
  starts_at       timestamptz not null default now(),
  ends_at         timestamptz,
  status          text not null default 'active' check (status in ('active', 'paused', 'ended')),
  every_n         int not null default 6 check (every_n between 3 and 50),
  impressions     int not null default 0,
  clicks          int not null default 0,
  created_by      text references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);
create table if not exists public.ad_views (
  ad_id   uuid not null references public.ad_campaigns(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  day     date not null default current_date,
  clicked boolean not null default false,
  primary key (ad_id, user_id, day)
);
alter table public.ad_campaigns enable row level security;   -- read through ads_for_me()
alter table public.ad_views enable row level security;

/** Active ads for the signed-in member (targeting: empty = everyone; stack or city must overlap when set). */
create or replace function public.ads_for_me() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text; me profiles;
begin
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

/** Counts one impression per member per ad per day, and clicks. */
create or replace function public.record_ad_event(p_ad uuid, p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; fresh boolean;
begin
  if uid is null or p_kind not in ('view', 'click') then return; end if;
  if not exists (select 1 from ad_campaigns where id = p_ad) then return; end if;
  if p_kind = 'view' then
    insert into ad_views (ad_id, user_id) values (p_ad, uid) on conflict do nothing returning true into fresh;
    if fresh then update ad_campaigns set impressions = impressions + 1 where id = p_ad; end if;
  else
    update ad_views set clicked = true where ad_id = p_ad and user_id = uid and day = current_date and not clicked returning true into fresh;
    if fresh then update ad_campaigns set clicks = clicks + 1 where id = p_ad; end if;
  end if;
end $$;

/** Admin: create or update a campaign. p: {id?, advertiser, advertiser_url, partner_username, headline, body, media_path,
 *  cta_label, cta_url, target_stacks[], target_cities[], days, every_n, status}. */
create or replace function public.admin_save_ad(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare aid uuid := nullif(p->>'id', '')::uuid; partner text; days int := nullif(p->>'days', '')::int;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p->>'advertiser', ''))) < 2 then raise exception 'Who is the advertiser?' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p->>'headline', ''))) < 4 then raise exception 'Add a headline.' using errcode = 'P0001'; end if;
  if nullif(trim(coalesce(p->>'partner_username', '')), '') is not null then
    select id into partner from profiles where lower(username) = lower(ltrim(trim(p->>'partner_username'), '@'));
    if partner is null then raise exception 'No member called @%.', ltrim(trim(p->>'partner_username'), '@') using errcode = 'P0001'; end if;
  end if;
  if aid is null then
    insert into ad_campaigns (advertiser, advertiser_url, partner_user_id, headline, body, media_path, cta_label, cta_url, target_stacks, target_cities,
                              ends_at, every_n, status, created_by)
    values (trim(p->>'advertiser'), nullif(trim(coalesce(p->>'advertiser_url', '')), ''), partner, trim(p->>'headline'), coalesce(p->>'body', ''),
            nullif(p->>'media_path', ''), coalesce(nullif(trim(coalesce(p->>'cta_label', '')), ''), 'Learn more'), nullif(trim(coalesce(p->>'cta_url', '')), ''),
            coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p->'target_stacks', '[]')) x), '{}'),
            coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p->'target_cities', '[]')) x), '{}'),
            case when days is null then null else now() + make_interval(days => days) end,
            coalesce(nullif(p->>'every_n', '')::int, 6), coalesce(nullif(p->>'status', ''), 'active'), auth.uid()::text)
    returning id into aid;
  else
    update ad_campaigns set advertiser = trim(p->>'advertiser'), advertiser_url = nullif(trim(coalesce(p->>'advertiser_url', '')), ''),
      partner_user_id = partner, headline = trim(p->>'headline'), body = coalesce(p->>'body', ''), media_path = nullif(p->>'media_path', ''),
      cta_label = coalesce(nullif(trim(coalesce(p->>'cta_label', '')), ''), 'Learn more'), cta_url = nullif(trim(coalesce(p->>'cta_url', '')), ''),
      every_n = coalesce(nullif(p->>'every_n', '')::int, every_n), status = coalesce(nullif(p->>'status', ''), status)
    where id = aid;
  end if;
  return aid;
end $$;

create or replace function public.admin_set_ad_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  update ad_campaigns set status = p_status where id = p_id;
end $$;

create or replace function public.admin_ads() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'advertiser', a.advertiser, 'headline', a.headline, 'status', a.status,
      'partner_username', p.username, 'impressions', a.impressions, 'clicks', a.clicks, 'every_n', a.every_n,
      'starts_at', a.starts_at, 'ends_at', a.ends_at, 'target_stacks', a.target_stacks, 'target_cities', a.target_cities) order by a.created_at desc)
    from ad_campaigns a left join profiles p on p.id = a.partner_user_id), '[]');
end $$;

revoke execute on function public._client_ip(), public._ip_check() from public, anon;
grant execute on function public._client_ip(), public._ip_check() to authenticated;
revoke execute on function public.admin_member_ips(text), public.admin_ban_ip(text, text, int), public.admin_unban_ip(text), public.admin_banned_ips(),
  public.ads_for_me(), public.record_ad_event(uuid, text), public.admin_save_ad(jsonb), public.admin_set_ad_status(uuid, text), public.admin_ads() from public, anon;
grant execute on function public.admin_member_ips(text), public.admin_ban_ip(text, text, int), public.admin_unban_ip(text), public.admin_banned_ips(),
  public.ads_for_me(), public.record_ad_event(uuid, text), public.admin_save_ad(jsonb), public.admin_set_ad_status(uuid, text), public.admin_ads() to authenticated;
