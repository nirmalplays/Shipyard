-- 0053: Player One decoration, judged 8 (2026-12-04). Idempotent.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('hd_deco_game_controller', 'avatar_frame', 'Player One', 'A pastel gamepad plugged into a tiny console that just paid out a coin, with lives to spare.', '{"illo":"game_controller"}', 'default', null, 'Free for everyone', null, 'epic', -88)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
