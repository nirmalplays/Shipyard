-- 0019: Discord-style profile styling + admin tools.
--   * New cosmetic slots: display name style (font) and profile effect; a free banner colour anyone can pick.
--   * Admins own every cosmetic (to preview and showcase them).
--   * Admin member search also matches email (the app does not collect phone numbers).
--   * Official announcements: company ads, hiring, hackathons and news, pinned on Home and optionally pushed to
--     everyone's notifications.
-- Idempotent.

-- ---------------------------------------------------------------- new slots
alter table public.cosmetics drop constraint if exists cosmetics_type_check;
alter table public.cosmetics add constraint cosmetics_type_check
  check (type in ('name_banner', 'avatar_frame', 'profile_cover', 'name_colour', 'title', 'name_font', 'profile_effect'));
alter table public.profiles add column if not exists equipped_font text, add column if not exists equipped_effect text,
  add column if not exists banner_color text;

-- equipped_* are server-owned (equip_cosmetic); banner_color is free but must be a hex colour.
create or replace function public.protect_style_fields() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then new.equipped_font := null; new.equipped_effect := null;
    else new.equipped_font := old.equipped_font; new.equipped_effect := old.equipped_effect; end if;
  end if;
  if new.banner_color is not null and new.banner_color !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'Banner colours are hex, like #5B3DF5.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect_style on public.profiles;
create trigger profiles_protect_style before insert or update on public.profiles for each row execute function public.protect_style_fields();

insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('font_default', 'name_font', 'Geist',            'The standard Shipyard type.',                 '{"style":"sans"}',      'default', null,          'Everyone has it',                 null, 'common',    100),
  ('font_mono',    'name_font', 'Terminal',         'Your name in monospace, like a commit.',      '{"style":"mono"}',      'rank',    'rank_silver', 'Reach Silver rank (250 Rep)',     null, 'uncommon',  101),
  ('font_serif',   'name_font', 'Editorial',        'Instrument Serif italic.',                    '{"style":"serif"}',     'rank',    'rank_gold',   'Reach Gold rank (1,000 Rep)',     null, 'rare',      102),
  ('font_heavy',   'name_font', 'Headline',         'Bold and tight.',                             '{"style":"heavy"}',     'rank',    'rank_elite',  'Reach Elite rank',                null, 'legendary', 103),
  ('font_spaced',  'name_font', 'Wide',             'Spaced capitals.',                            '{"style":"spaced"}',    'admin',   null,          'Given by the Shipyard team',      null, 'epic',      104),
  ('fx_sparkle',   'profile_effect', 'Sparkle',     'Small sparks drift over your profile.',       '{"style":"sparkle","color":"lime","animated":true}',   'rank',  'rank_gold',  'Reach Gold rank (1,000 Rep)', null, 'rare',      110),
  ('fx_snow',      'profile_effect', 'Snowfall',    'Quiet snow over your profile.',               '{"style":"snow","color":"white","animated":true}',     'admin', null,         'Given by the Shipyard team',  null, 'epic',      111),
  ('fx_stars',     'profile_effect', 'Starfield',   'Twinkling stars behind your name.',           '{"style":"stars","color":"violet","animated":true}',   'rank',  'rank_elite', 'Reach Elite rank',            null, 'legendary', 112),
  ('fx_confetti',  'profile_effect', 'Got hired',   'Confetti that celebrates your offer.',        '{"style":"confetti","color":"gold","animated":true}',  'admin', null,         'Given by the Shipyard team',  null, 'epic',      113)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text, rarity = excluded.rarity, sort = excluded.sort;

-- Rank-based unlocks reuse the rank badges; give the new items to everyone who already holds them.
insert into user_cosmetics (user_id, cosmetic_id, source)
  select ub.user_id, c.id, 'badge' from cosmetics c join user_badges ub on ub.badge_id = c.unlock_badge
  where c.type in ('name_font', 'profile_effect') and c.unlock_badge is not null
on conflict do nothing;

-- ---------------------------------------------------------------- equip (new slots; admins own everything)
create or replace function public.equip_cosmetic(p_type text, p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; cz cosmetics; admin boolean;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if p_type not in ('name_banner', 'avatar_frame', 'profile_cover', 'name_colour', 'title', 'name_font', 'profile_effect') then raise exception 'Unknown cosmetic type.'; end if;
  admin := public.is_admin();
  if p_id is not null then
    select * into cz from cosmetics where id = p_id;
    if cz.id is null or cz.type <> p_type then raise exception 'That item doesn''t fit here.' using errcode = 'P0001'; end if;
    if not admin and cz.unlock_kind <> 'default' and not exists (select 1 from user_cosmetics where user_id = uid and cosmetic_id = p_id) then
      raise exception 'You haven''t unlocked %. %.', cz.name, cz.unlock_text using errcode = 'P0001';
    end if;
    if not admin and not _holds(uid, cz.hold_rule) then
      raise exception '% is only shown while you hold the tier.', cz.name using errcode = 'P0001';
    end if;
  end if;
  case p_type
    when 'name_banner' then update profiles set equipped_banner = p_id where id = uid;
    when 'avatar_frame' then update profiles set equipped_frame = p_id where id = uid;
    when 'profile_cover' then update profiles set equipped_cover = p_id where id = uid;
    when 'name_colour' then update profiles set equipped_colour = p_id where id = uid;
    when 'title' then update profiles set equipped_title = p_id, title = coalesce(cz.name, '') where id = uid;
    when 'name_font' then update profiles set equipped_font = p_id where id = uid;
    when 'profile_effect' then update profiles set equipped_effect = p_id where id = uid;
  end case;
end $$;

create or replace function public.my_cosmetics() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text; p profiles; admin boolean;
begin
  select * into p from profiles where id = uid;
  if p.id is null then raise exception 'Sign in first.'; end if;
  admin := coalesce(p.is_admin, false);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'type', c.type, 'name', c.name, 'description', c.description, 'art', c.art, 'unlock_kind', c.unlock_kind,
      'unlock_badge', c.unlock_badge, 'unlock_text', c.unlock_text, 'rarity', c.rarity, 'hold_rule', c.hold_rule,
      'owned', admin or c.unlock_kind = 'default' or uc.cosmetic_id is not null,
      'held', admin or _holds(uid, c.hold_rule),
      'equipped', coalesce(c.id in (p.equipped_banner, p.equipped_frame, p.equipped_cover, p.equipped_colour, p.equipped_title,
                                     p.equipped_font, p.equipped_effect), false)) order by c.sort)
    from cosmetics c left join user_cosmetics uc on uc.cosmetic_id = c.id and uc.user_id = uid), '[]');
end $$;

-- ---------------------------------------------------------------- admin: find members by name, @username, id or email
create or replace function public.admin_find_users(p_q text) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare q text := lower(btrim(coalesce(p_q, '')));
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  q := ltrim(q, '@');
  if length(q) < 2 then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'username', u.username, 'email', u.email, 'rep', u.rep, 'banned', u.banned,
             'suspended_until', u.suspended_until, 'muted_until', u.muted_until, 'is_pool_mod', u.is_pool_mod, 'is_admin', u.is_admin,
             'created_at', u.created_at,
             'strikes', (select count(*) from strikes s where s.user_id = u.id and not s.reversed and s.created_at > now() - interval '180 days'))
           order by (u.username = q or lower(u.email) = q) desc, u.username)
    from (select p.*, au.email from profiles p left join auth.users au on au.id::text = p.id
          where p.id = p_q or lower(p.username) like '%' || q || '%' or lower(p.name) like '%' || q || '%' or lower(au.email) like '%' || q || '%'
          order by (lower(p.username) = q or lower(au.email) = q) desc, p.username limit 30) u
  ), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------- official announcements
/**
 * Admin-only: publish an official post (kind: announcement | hiring | hackathon | sponsored) as the admin account,
 * pinned on everyone's Home, optionally notifying every member. Returns the post id.
 */
create or replace function public.admin_announce(p_kind text, p_title text, p_body text, p_link text default null, p_notify boolean default true)
returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; pid text; label text; t text := trim(coalesce(p_title, '')); b text := trim(coalesce(p_body, ''));
  l text := nullif(trim(coalesce(p_link, '')), '');
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  label := case p_kind when 'hiring' then 'Hiring' when 'hackathon' then 'Hackathon' when 'sponsored' then 'Sponsored' else 'Announcement' end;
  if length(t) < 4 or length(t) > 200 then raise exception 'Titles are 4 to 200 characters.' using errcode = 'P0001'; end if;
  if length(b) > 5000 then raise exception 'Announcements are 5,000 characters max.' using errcode = 'P0001'; end if;
  if l is not null and l !~* '^https?://' then l := 'https://' || l; end if;
  pid := 'ann_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12);
  insert into posts (id, author_id, type, title, body, link, flair, pinned)
    values (pid, uid, case when l is null then 'text' else 'link' end, t, b, l, label, true);
  if p_notify then
    insert into notifications (user_id, icon, text, href)
      select p.id, case p_kind when 'hiring' then 'briefcase' when 'hackathon' then 'trophy' else 'bell' end,
             label || ': ' || t, '/post/' || pid
      from profiles p where p.id <> uid and not p.banned and not p.is_seed;
  end if;
  return pid;
end $$;

/** Admin-only: unpin (or re-pin) an official post. */
create or replace function public.admin_pin_post(p_id text, p_pinned boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  update posts set pinned = p_pinned where id = p_id;
end $$;

revoke execute on function public.admin_announce(text, text, text, text, boolean), public.admin_pin_post(text, boolean),
  public.admin_find_users(text), public.equip_cosmetic(text, text), public.my_cosmetics() from public, anon;
grant execute on function public.admin_announce(text, text, text, text, boolean), public.admin_pin_post(text, boolean),
  public.admin_find_users(text), public.equip_cosmetic(text, text), public.my_cosmetics() to authenticated;
