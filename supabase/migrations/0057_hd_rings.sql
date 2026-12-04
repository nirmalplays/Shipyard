-- 0057: Little Oni and Koi Lantern ring decorations, judged 8 (2026-12-04). Idempotent.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('hd_deco_oni_ring', 'avatar_frame', 'Little Oni', 'A grumpy little oni guards a black and red lacquer ring, with a silk tassel and a tiny gold bell swinging below.', '{"illo":"oni_ring"}', 'default', null, 'Free for everyone', null, 'epic', -91),
  ('hd_deco_koi_lantern', 'avatar_frame', 'Koi Lantern', 'A glowing paper lantern sways over a deep teal lacquer ring while two koi chase each other round the bottom.', '{"illo":"koi_lantern"}', 'default', null, 'Free for everyone', null, 'epic', -92)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
