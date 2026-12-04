-- 0051: nameplates set 2, each judged 8+ (2026-12-04). Idempotent.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('hd_plate_autumn_leaves', 'name_banner', 'Fox Nap',      'A tiny fox snoozes on a maple branch while golden-hour leaves drift by.',            '{"illo":"autumn_leaves"}', 'default', null, 'Free for everyone', null, 'epic', -95),
  ('hd_plate_arcade_night',  'name_banner', 'Arcade Night', 'A neon arcade cabinet glows in the dark, and the high score is still yours.',        '{"illo":"arcade_night"}',  'default', null, 'Free for everyone', null, 'rare', -94),
  ('hd_plate_ocean_sunset',  'name_banner', 'Lantern Sail', 'A little sailboat glides home with its lantern lit as the sun melts into the sea.', '{"illo":"ocean_sunset"}',  'default', null, 'Free for everyone', null, 'epic', -93)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
