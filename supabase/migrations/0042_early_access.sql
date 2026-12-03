-- Early access: every cosmetic is free for everyone while app_flags.cosmetics_free is on (badges and achievements are not
-- affected). Turn it off with: update app_flags set enabled = false where key = 'cosmetics_free'; the old unlock rules apply again.
-- Everyone who joins while app_flags.founding_testers is on gets the permanent "Founding Tester" title, equipped for them.

create table if not exists public.app_flags (key text primary key, enabled boolean not null default false, updated_at timestamptz not null default now());
alter table public.app_flags enable row level security;
drop policy if exists app_flags_read on public.app_flags;
create policy app_flags_read on public.app_flags for select using (true);
insert into public.app_flags (key, enabled) values ('cosmetics_free', true), ('founding_testers', true)
  on conflict (key) do update set enabled = excluded.enabled, updated_at = now();

create or replace function public._cosmetics_free() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select enabled from app_flags where key = 'cosmetics_free'), false)
$$;

CREATE OR REPLACE FUNCTION public.my_cosmetics()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid text := auth.uid()::text; p profiles; admin boolean;
begin
  select * into p from profiles where id = uid;
  if p.id is null then raise exception 'Sign in first.'; end if;
  admin := coalesce(p.is_admin, false) or public._cosmetics_free();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'type', c.type, 'name', c.name, 'description', c.description, 'art', c.art, 'unlock_kind', c.unlock_kind,
      'unlock_badge', c.unlock_badge, 'unlock_text', c.unlock_text, 'rarity', c.rarity, 'hold_rule', c.hold_rule,
      'owned', admin or c.unlock_kind = 'default' or uc.cosmetic_id is not null,
      'held', admin or _holds(uid, c.hold_rule),
      'equipped', coalesce(c.id in (p.equipped_banner, p.equipped_frame, p.equipped_cover, p.equipped_colour, p.equipped_title,
                                     p.equipped_font, p.equipped_effect, p.equipped_card), false)) order by c.sort)
    from cosmetics c left join user_cosmetics uc on uc.cosmetic_id = c.id and uc.user_id = uid), '[]');
end $function$;

CREATE OR REPLACE FUNCTION public.equip_cosmetic(p_type text, p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare uid text := auth.uid()::text; cz cosmetics; admin boolean;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if p_type not in ('name_banner', 'avatar_frame', 'profile_cover', 'name_colour', 'title', 'name_font', 'profile_effect', 'card_frame') then raise exception 'Unknown cosmetic type.'; end if;
  admin := public.is_admin() or public._cosmetics_free();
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
    when 'card_frame' then update profiles set equipped_card = p_id where id = uid;
  end case;
end $function$;

insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort)
values ('v4_title_founding_tester', 'title', 'Founding Tester', 'Here before launch. Helped shape Shipyard.', '{}'::jsonb, 'admin', null,
        'Joined Shipyard during early access', null, 'legendary', 39)
on conflict (id) do update set name = excluded.name, description = excluded.description, unlock_text = excluded.unlock_text, rarity = excluded.rarity, sort = excluded.sort;

create or replace function public._grant_founding_tester(p_user text) returns void language plpgsql security definer set search_path = public as $$
begin
  insert into user_cosmetics (user_id, cosmetic_id, source) values (p_user, 'v4_title_founding_tester', 'early_access')
    on conflict do nothing;
  update profiles set equipped_title = 'v4_title_founding_tester', title = 'Founding Tester'
   where id = p_user and (equipped_title is null or equipped_title = '');
end $$;

create or replace function public._founding_tester_on_join() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce((select enabled from app_flags where key = 'founding_testers'), false) then
    perform _grant_founding_tester(new.id);
  end if;
  return new;
end $$;
drop trigger if exists profiles_founding_tester on public.profiles;
create trigger profiles_founding_tester after insert on public.profiles for each row execute function public._founding_tester_on_join();

-- Everyone already here.
select public._grant_founding_tester(id) from public.profiles;
