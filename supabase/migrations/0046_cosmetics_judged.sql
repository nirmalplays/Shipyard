-- 0046: the first redesigned cosmetics that passed the judge (score 8+; the bar the owner set on 2026-12-04).
-- Art lives in src/components/fx/illo/decosHd.ts and cardsHd.ts; rows point at it by key. Idempotent.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('hd_deco_debug_duck', 'avatar_frame', 'Debug Duck', 'A rubber duck in a bubble bath, with a bug toy for company.', '{"illo":"debug_duck"}', 'default', null, 'Free for everyone', null, 'epic', -100),
  ('hd_card_loaf_cat',   'card_frame',   'Loaf Cat',   'A ginger cat loafing on top of your card.',                    '{"illo":"loaf_cat"}',   'default', null, 'Free for everyone', null, 'epic', -100)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
