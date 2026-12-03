-- 0047: the three redesigned cosmetics the judge scored 7, added at the owner's request (2026-12-04).
-- Art lives in src/components/fx/illo/decosHd.ts and cardsHd.ts; rows point at it by key. Idempotent.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('hd_deco_ramen',     'avatar_frame', 'Midnight Ramen',   'A steaming bowl of late-night ramen, chopsticks ready.', '{"illo":"ramen"}',     'default', null, 'Free for everyone', null, 'rare', -99),
  ('hd_deco_phones',    'avatar_frame', 'Lo-fi Headphones', 'Glowing headphones and floating notes. Study beats on.', '{"illo":"phones"}',    'default', null, 'Free for everyone', null, 'rare', -98),
  ('hd_card_lily_pond', 'card_frame',   'Lily Pond',        'Frogs lounging on lily pads across the top of your card.', '{"illo":"lily_pond"}', 'default', null, 'Free for everyone', null, 'rare', -99)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
