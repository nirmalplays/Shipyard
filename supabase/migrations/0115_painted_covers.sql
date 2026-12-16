-- Painted profile covers: 13 anime scenery covers (pictures in assets/covers, bundled with the app), each with a
-- scene overlay drawn on top of the picture (fx/illo/coverOverlays.ts): breathing moon, flickering lanterns, water
-- glints, falling maple/sakura/wisteria, snow, fireflies, mist, birds and city lights. Art supplied by the owner.
-- The seven moonlit night scenes join the Moonlit Heroines bundle (its shop banner is the heroines key art);
-- the dusk, daytime and city scenes are singles. focus = [x %, y %] kept in view when the cover is cropped.

insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('cov_fox_shrine', 'profile_cover', 'Fox Shrine', 'A fox mask and a resting blade at a moonlit shrine. Maple leaves tumble, mist rolls in and the lanterns flicker.',
    '{"img":"cov_fox_shrine","illo":"cv_fox_shrine","focus":[62,38],"bundle":"Moonlit Heroines","hero":true,"bundleImg":"heroines_banner","bundleBlurb":"Painted heroines and the moonlit places they walk: petals, lanterns and moonlight move across your name and profile."}',
    'default', null, 'Free during testing', null, 'legendary', -320),
  ('cov_wisteria_bridge', 'profile_cover', 'Wisteria Bridge', 'A lantern-lit bridge under hanging wisteria and a full moon, lilac petals drifting onto the water.',
    '{"img":"cov_wisteria_bridge","illo":"cv_wisteria_bridge","focus":[60,40],"bundle":"Moonlit Heroines"}', 'default', null, 'Free during testing', null, 'legendary', -319),
  ('cov_snow_shrine', 'profile_cover', 'Snow Shrine', 'Shrine steps in deep snow under a giant moon. Snow keeps falling and the lanterns glow warm.',
    '{"img":"cov_snow_shrine","illo":"cv_snow_shrine","focus":[55,35],"bundle":"Moonlit Heroines"}', 'default', null, 'Free during testing', null, 'legendary', -318),
  ('cov_bamboo_path', 'profile_cover', 'Bamboo Path', 'Stone steps through a bamboo forest to a torii gate, fireflies wandering under the moon.',
    '{"img":"cov_bamboo_path","illo":"cv_bamboo_path","focus":[66,40],"bundle":"Moonlit Heroines"}', 'default', null, 'Free during testing', null, 'legendary', -317),
  ('cov_moon_tide', 'profile_cover', 'Moon Tide', 'A cliffside torii over a night sea. Moonlight glints on the waves and spray bursts off the rocks.',
    '{"img":"cov_moon_tide","illo":"cv_moon_tide","focus":[70,40],"bundle":"Moonlit Heroines"}', 'default', null, 'Free during testing', null, 'legendary', -316),
  ('cov_shrine_steps', 'profile_cover', 'Shrine Steps', 'Red torii and lanterns on the climb to a hilltop shrine, sakura petals falling under the moon.',
    '{"img":"cov_shrine_steps","illo":"cv_shrine_steps","focus":[60,30],"bundle":"Moonlit Heroines"}', 'default', null, 'Free during testing', null, 'legendary', -315),
  ('cov_moon_library', 'profile_cover', 'Moonlit Library', 'A grand library by moonlight. Pages float through the air and dust drifts up through the lamplight.',
    '{"img":"cov_moon_library","illo":"cv_moon_library","focus":[60,35],"bundle":"Moonlit Heroines"}', 'default', null, 'Free during testing', null, 'legendary', -314),
  ('cov_sakura_dusk', 'profile_cover', 'Sakura Dusk', 'A blossom-covered bridge at sunset, floating lanterns bobbing on a glowing lake.',
    '{"img":"cov_sakura_dusk","illo":"cv_sakura_dusk","focus":[55,60]}', 'default', null, 'Free during testing', null, 'epic', -313),
  ('cov_painters_balcony', 'profile_cover', 'Painter''s Balcony', 'An easel on an autumn balcony above a sunset valley, maple leaves blowing past.',
    '{"img":"cov_painters_balcony","illo":"cv_painters_balcony","focus":[55,50]}', 'default', null, 'Free during testing', null, 'epic', -312),
  ('cov_sakura_rooftop', 'profile_cover', 'Sakura Rooftop', 'A school rooftop in spring, petals blowing over the city and the tower beacon blinking.',
    '{"img":"cov_sakura_rooftop","illo":"cv_sakura_rooftop","focus":[55,38]}', 'default', null, 'Free during testing', null, 'epic', -311),
  ('cov_rooftop_noon', 'profile_cover', 'Rooftop Noon', 'A sunny rooftop over the city at midday, birds crossing a deep blue sky.',
    '{"img":"cov_rooftop_noon","illo":"cv_rooftop_noon","focus":[60,35]}', 'default', null, 'Free during testing', null, 'epic', -310),
  ('cov_neon_heights', 'profile_cover', 'City Heights', 'A rooftop above a city at night, windows flickering on and red beacons blinking.',
    '{"img":"cov_neon_heights","illo":"cv_neon_heights","focus":[45,30]}', 'default', null, 'Free during testing', null, 'epic', -309),
  ('cov_fisheye_city', 'profile_cover', 'Skyline Lens', 'The whole city curving below a wide-lens rooftop view, birds and clouds drifting by.',
    '{"img":"cov_fisheye_city","illo":"cv_fisheye_city","focus":[45,35]}', 'default', null, 'Free during testing', null, 'epic', -308)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
