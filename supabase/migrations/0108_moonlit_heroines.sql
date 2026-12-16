-- Bundle renamed to "Moonlit Heroines" (the name and blurb now live in the data). Star Tagger swapped out for Violet Scope.
update public.cosmetics set hidden = true where id = 'img_star_tagger';
update public.cosmetics set hidden = false, sort = -209, art = art || '{"fy":32}'::jsonb where id = 'img_violet_scope';
update public.cosmetics set art = art || '{"bundle":"Moonlit Heroines","bundleBlurb":"Ten painted heroines that move: petals, neon, moonlight and sparks drift across your name."}'::jsonb where id in ('img_moon_witch', 'img_sakura_parasol', 'img_wisteria_moon', 'img_shutter_bloom', 'img_moonlit_palette', 'img_neon_hoodie', 'img_halo_wings', 'img_crimson_brush', 'img_fox_mask_blade', 'img_violet_scope');
