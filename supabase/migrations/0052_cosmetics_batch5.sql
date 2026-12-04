-- 0052: decorations set C, each judged 8+ (2026-12-04). Idempotent.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('hd_deco_latte_cat',      'avatar_frame', 'Latte Cat',      'A foam kitty peeks out of a pink mug while its steam curls into a little heart.',          '{"illo":"latte_cat"}',      'default', null, 'Free for everyone', null, 'epic', -91),
  ('hd_deco_astro_helmet',   'avatar_frame', 'Astro Helmet',   'A glossy space helmet with a planet in orbit and a tiny astronaut bear on a tether.',     '{"illo":"astro_helmet"}',   'default', null, 'Free for everyone', null, 'legendary', -90),
  ('hd_deco_mushroom_grove', 'avatar_frame', 'Mushroom Grove', 'Red toadstools, a snail out for a stroll and fireflies glowing round a curly sprout.',   '{"illo":"mushroom_grove"}', 'default', null, 'Free for everyone', null, 'rare', -89)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
