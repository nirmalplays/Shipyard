-- 0050: third batch of the redesign, each judged 8+ (2026-12-04). Brings the redesign to 20 judged items. Idempotent.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('hd_deco_pixel_cat',     'avatar_frame', 'Nap Cat',      'A sleepy ginger pixel cat naps on your avatar while its yarn ball unravels below.', '{"illo":"pixel_cat"}',    'default', null, 'Free for everyone', null, 'rare', -92),
  ('hd_plate_galaxy_whale', 'name_banner',  'Galaxy Whale', 'A glowing cosmic whale swims past the moon, trailing a nebula behind it.',          '{"illo":"galaxy_whale"}', 'default', null, 'Free for everyone', null, 'legendary', -100)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
