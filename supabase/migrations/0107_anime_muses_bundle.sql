-- Namecards trimmed to one shop bundle, "Anime Muses": 10 painted heroines, each with its face position (fy) so
-- the short nameplate frames the face. Everything else from the painted set and the two code-drawn cards is hidden
-- (rows kept; owners keep what they equipped).

update public.cosmetics set art = art || '{"bundle":"Anime Muses","fy":38}'::jsonb, sort = -200, hidden = false where id = 'img_moon_witch';
update public.cosmetics set art = art || '{"bundle":"Anime Muses","fy":36}'::jsonb, sort = -201, hidden = false where id = 'img_sakura_parasol';
update public.cosmetics set art = art || '{"bundle":"Anime Muses","fy":40}'::jsonb, sort = -202, hidden = false where id = 'img_wisteria_moon';
update public.cosmetics set art = art || '{"bundle":"Anime Muses","fy":38}'::jsonb, sort = -203, hidden = false where id = 'img_shutter_bloom';
update public.cosmetics set art = art || '{"bundle":"Anime Muses","fy":42}'::jsonb, sort = -204, hidden = false where id = 'img_star_tagger';
update public.cosmetics set art = art || '{"bundle":"Anime Muses","fy":34}'::jsonb, sort = -205, hidden = false where id = 'img_moonlit_palette';
update public.cosmetics set art = art || '{"bundle":"Anime Muses","fy":32}'::jsonb, sort = -206, hidden = false where id = 'img_neon_hoodie';
update public.cosmetics set art = art || '{"bundle":"Anime Muses","fy":28}'::jsonb, sort = -207, hidden = false where id = 'img_halo_wings';
update public.cosmetics set art = art || '{"bundle":"Anime Muses","fy":36}'::jsonb, sort = -208, hidden = false where id = 'img_crimson_brush';
update public.cosmetics set art = art || '{"bundle":"Anime Muses","fy":34}'::jsonb, sort = -209, hidden = false where id = 'img_fox_mask_blade';
update public.cosmetics set hidden = true where id in ('img_neon_riff', 'img_starlit_grimoire', 'img_moon_fan', 'img_sunflower_glasshouse', 'img_rainy_lofi', 'img_spark_wrench', 'img_rose_quill', 'img_violet_scope', 'img_gear_heart', 'nc_shutter_rush', 'nc_golden_stroke');
