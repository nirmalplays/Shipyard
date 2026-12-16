-- Moonlit Heroines: the bundle's shop banner uses the painted group key art (assets/namecards/heroines_banner.webp).
-- Builds without the image fall back to Wisteria Moon's art.
update public.cosmetics set art = art || '{"bundleImg":"heroines_banner"}'::jsonb where id = 'img_wisteria_moon';
