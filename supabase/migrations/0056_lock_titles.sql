-- 0056: Titles must be earned. The admin / cosmetics_free override no longer unlocks titles; admins only get the
-- team titles (unlock_kind 'admin': Shipyard Team, Founding Member, Founding Tester). Everyone else earns titles or
-- has them granted (user_cosmetics). Idempotent.

create or replace function public._title_owned(uid text, cz cosmetics, is_adm boolean) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select cz.unlock_kind = 'default'
      or (is_adm and cz.unlock_kind = 'admin')
      or exists (select 1 from user_cosmetics where user_id = uid and cosmetic_id = cz.id)
$$;

create or replace function public.my_cosmetics() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
declare uid text := auth.uid()::text; p profiles; admin boolean; real_admin boolean;
begin
  select * into p from profiles where id = uid;
  if p.id is null then raise exception 'Sign in first.'; end if;
  real_admin := coalesce(p.is_admin, false);
  admin := real_admin or public._cosmetics_free();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'type', c.type, 'name', c.name, 'description', c.description, 'art', c.art, 'unlock_kind', c.unlock_kind,
      'unlock_badge', c.unlock_badge, 'unlock_text', c.unlock_text, 'rarity', c.rarity, 'hold_rule', c.hold_rule,
      'owned', case when c.type = 'title' then public._title_owned(uid, c, real_admin)
                    else admin or c.unlock_kind = 'default' or uc.cosmetic_id is not null end,
      'held', case when c.type = 'title' then _holds(uid, c.hold_rule) else admin or _holds(uid, c.hold_rule) end,
      'equipped', coalesce(c.id in (p.equipped_banner, p.equipped_frame, p.equipped_cover, p.equipped_colour, p.equipped_title,
                                     p.equipped_font, p.equipped_effect, p.equipped_card), false)) order by c.sort)
    from cosmetics c left join user_cosmetics uc on uc.cosmetic_id = c.id and uc.user_id = uid where not c.hidden), '[]');
end $function$;

create or replace function public.equip_cosmetic(p_type text, p_id text) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare uid text := auth.uid()::text; cz cosmetics; admin boolean;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if p_type not in ('name_banner', 'avatar_frame', 'profile_cover', 'name_colour', 'title', 'name_font', 'profile_effect', 'card_frame') then raise exception 'Unknown cosmetic type.'; end if;
  admin := public.is_admin() or public._cosmetics_free();
  if p_id is not null then
    select * into cz from cosmetics where id = p_id;
    if cz.id is null or cz.hidden or cz.type <> p_type then raise exception 'That item doesn''t fit here.' using errcode = 'P0001'; end if;
    if p_type = 'title' then
      if not public._title_owned(uid, cz, public.is_admin()) then
        raise exception 'You haven''t unlocked %. %.', cz.name, cz.unlock_text using errcode = 'P0001';
      end if;
      if not _holds(uid, cz.hold_rule) then
        raise exception '% is only shown while you hold the tier.', cz.name using errcode = 'P0001';
      end if;
    else
      if not admin and cz.unlock_kind <> 'default' and not exists (select 1 from user_cosmetics where user_id = uid and cosmetic_id = p_id) then
        raise exception 'You haven''t unlocked %. %.', cz.name, cz.unlock_text using errcode = 'P0001';
      end if;
      if not admin and not _holds(uid, cz.hold_rule) then
        raise exception '% is only shown while you hold the tier.', cz.name using errcode = 'P0001';
      end if;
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

-- Take off any title someone is wearing but no longer owns.
update profiles p set equipped_title = null, title = ''
  from cosmetics c
 where c.id = p.equipped_title and c.type = 'title'
   and not public._title_owned(p.id, c, coalesce(p.is_admin, false));
