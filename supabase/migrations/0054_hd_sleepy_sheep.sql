-- 0054: Counting Sheep decoration, judged 8 (2026-12-04). Idempotent.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('hd_deco_sleepy_sheep', 'avatar_frame', 'Counting Sheep', 'A fluffy sheep dozing on a cloud under a crescent moon, still counting in its sleep.', '{"illo":"sleepy_sheep"}', 'default', null, 'Free for everyone', null, 'epic', -89)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
