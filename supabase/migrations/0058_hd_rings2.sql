-- 0058: Maple Moon and Lucky Daruma ring decorations, judged 8 (2026-12-04). Idempotent.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('hd_deco_maple_moon', 'avatar_frame', 'Maple Moon', 'A warm wooden ring under a harvest moon where a little rabbit pounds mochi, with red and gold maple leaves sweeping round.', '{"illo":"maple_moon"}', 'default', null, 'Free for everyone', null, 'epic', -93),
  ('hd_deco_lucky_daruma', 'avatar_frame', 'Lucky Daruma', 'A chubby daruma with one eye painted and one still waiting for its wish, beside a red lacquer ring wrapped in gold clouds.', '{"illo":"lucky_daruma"}', 'default', null, 'Free for everyone', null, 'epic', -94)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
