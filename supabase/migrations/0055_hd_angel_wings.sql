-- 0055: Angel Wings decoration, judged 8 (2026-12-04). Idempotent.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('hd_deco_angel_wings', 'avatar_frame', 'Angel Wings', 'Soft lavender wings sweep up behind you under a glowing golden halo, with a few loose feathers drifting down.', '{"illo":"angel_wings"}', 'default', null, 'Free for everyone', null, 'epic', -90)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
