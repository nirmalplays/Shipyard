-- Moonlit Heroines grows to 12 (fills the 3-column shop grid): Moon Fan + Starlit Grimoire join.
update public.cosmetics set hidden = false, sort = -210, art = art || '{"fy":30}'::jsonb where id = 'img_moon_fan';
update public.cosmetics set hidden = false, sort = -211, art = art || '{"fy":34}'::jsonb where id = 'img_starlit_grimoire';
update public.cosmetics set art = art || '{"bundle":"Moonlit Heroines","bundleBlurb":"Twelve painted heroines that move: petals, neon, moonlight and sparks drift across your name."}'::jsonb
  where art->>'bundle' = 'Moonlit Heroines' or id in ('img_moon_fan','img_starlit_grimoire');
