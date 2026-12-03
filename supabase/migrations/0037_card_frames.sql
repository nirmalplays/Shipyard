-- Card frames: illustrated art that hangs over the top edge of the profile card (a new cosmetic slot).
alter table public.cosmetics drop constraint if exists cosmetics_type_check;
alter table public.cosmetics add constraint cosmetics_type_check
  check (type in ('name_banner', 'avatar_frame', 'profile_cover', 'name_colour', 'title', 'name_font', 'profile_effect', 'card_frame'));
alter table public.profiles add column if not exists equipped_card text;

-- equipped_* are server-owned (equip_cosmetic); banner_color is free but must be a hex colour.
create or replace function public.protect_style_fields() returns trigger
language plpgsql as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then new.equipped_font := null; new.equipped_effect := null; new.equipped_card := null;
    else new.equipped_font := old.equipped_font; new.equipped_effect := old.equipped_effect; new.equipped_card := old.equipped_card; end if;
  end if;
  if new.banner_color is not null and new.banner_color !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'Banner colours are hex, like #5B3DF5.' using errcode = 'P0001';
  end if;
  return new;
end $$;

create or replace function public.equip_cosmetic(p_type text, p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; cz cosmetics; admin boolean;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if p_type not in ('name_banner', 'avatar_frame', 'profile_cover', 'name_colour', 'title', 'name_font', 'profile_effect', 'card_frame') then raise exception 'Unknown cosmetic type.'; end if;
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
    when 'card_frame' then update profiles set equipped_card = p_id where id = uid;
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
                                     p.equipped_font, p.equipped_effect, p.equipped_card), false)) order by c.sort)
    from cosmetics c left join user_cosmetics uc on uc.cosmetic_id = c.id and uc.user_id = uid), '[]');
end $$;
