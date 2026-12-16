-- Moonlit Heroines: Neon Hoodie swapped out for Rainy Lofi (user feedback).
update public.cosmetics set hidden = true where id = 'img_neon_hoodie';
update public.cosmetics set hidden = false, sort = -206,
  art = art || '{"fy":34,"bundle":"Moonlit Heroines","bundleBlurb":"Ten painted heroines that move: petals, neon, moonlight and sparks drift across your name."}'::jsonb
  where id = 'img_rainy_lofi';
update public.cosmetics set art = art || '{"hero":true}'::jsonb where id = 'img_wisteria_moon';
