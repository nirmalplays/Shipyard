-- Namecards: gacha-style slanted name banners with an original grown-up anime heroine (code-drawn, src/components/fx/illo/namecards.ts).
-- Judge scored both 7/10; the user approved shipping them at 7 (2026-12-16).

insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('nc_shutter_rush', 'name_banner', 'Shutter Rush', 'A silver-haired heroine in red glasses and a frilled headband leans into the card and aims her camera at you, its red lens flaring over a soft pink swirl.', '{"illo":"shutter_rush","bundle":"Namecards"}', 'default', null, 'Free during testing', null, 'legendary', -150),
  ('nc_golden_stroke', 'name_banner', 'Golden Stroke', 'A pink twin-tailed artist sweeps her calligraphy brush through a gold-to-red ribbon of wet paint under a turning sunburst.', '{"illo":"golden_stroke","bundle":"Namecards"}', 'default', null, 'Free during testing', null, 'legendary', -151)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
