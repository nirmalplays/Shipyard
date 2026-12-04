-- 0060: Celestial Gilt, Dawn Gilt and Bamboo Swallow nameplates, judged 8 (2026-12-04). Idempotent.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('hd_plate_celestial_gilt', 'name_banner', 'Celestial Gilt', 'A midnight sky in a gilded filigree frame, where the stars form a tiny ship and a golden shooting star streaks past.', '{"illo":"celestial_gilt"}', 'default', null, 'Free for everyone', null, 'epic', -95),
  ('hd_plate_dawn_gilt', 'name_banner', 'Dawn Gilt', 'A lilac to peach sunrise in a rose-gold frame, with a crescent moon cradling a sleepy little star.', '{"illo":"dawn_gilt"}', 'default', null, 'Free for everyone', null, 'epic', -96),
  ('hd_plate_bamboo_swallow', 'name_banner', 'Bamboo Swallow', 'Misty green watercolour with distant mountains, swaying bamboo and a swallow gliding home with a leaf.', '{"illo":"bamboo_swallow"}', 'default', null, 'Free for everyone', null, 'epic', -97)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
