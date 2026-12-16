-- Moonlit Heroines: Shutter Bloom swapped out for Neon Riff (user feedback).
update public.cosmetics set hidden = true where id = 'img_shutter_bloom';
update public.cosmetics set hidden = false, sort = -203,
  art = art || '{"fy":30,"bundle":"Moonlit Heroines","bundleBlurb":"Twelve painted heroines that move: petals, neon, moonlight and sparks drift across your name."}'::jsonb
  where id = 'img_neon_riff';
