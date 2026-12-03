-- The owner trashed the whole visual cosmetics catalogue after the art review (nothing scored above 8).
-- Deletes every non-title cosmetic; user_cosmetics rows go with them (on delete cascade). Titles stay.
-- The redesigned set is added later, item by item, once each scores 9+ with the judge.
update public.profiles set equipped_banner = null, equipped_frame = null, equipped_cover = null, equipped_colour = null,
  equipped_font = null, equipped_effect = null, equipped_card = null
 where coalesce(equipped_banner, equipped_frame, equipped_cover, equipped_colour, equipped_font, equipped_effect, equipped_card) is not null;
delete from public.cosmetics where type <> 'title';
