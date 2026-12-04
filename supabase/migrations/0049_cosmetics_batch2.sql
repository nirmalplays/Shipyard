-- 0049: second batch of the redesign, each judged 8+ (2026-12-04). Idempotent.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('hd_deco_ghost_buddy',     'avatar_frame',   'Candle Ghost',         'A chubby, blushing ghost waves hello with a candle, trailing a wisp down to a sleepy moon.', '{"illo":"ghost_buddy"}',     'default', null, 'Free for everyone', null, 'epic',      -94),
  ('hd_deco_frog_prince',     'avatar_frame',   'Frog Prince',          'A crowned frog in a royal sash sits on his lily pad while a dragonfly rests nearby.',       '{"illo":"frog_prince"}',     'default', null, 'Free for everyone', null, 'rare',      -93),
  ('hd_plate_koi_pond',       'name_banner',    'Koi Pond',             'Two koi chase each other under curled lily pads while light dances on the water.',          '{"illo":"koi_pond"}',        'default', null, 'Free for everyone', null, 'epic',      -98),
  ('hd_plate_rainy_window',   'name_banner',    'Rainy Window Cat',     'A cat watches the rain from a cozy windowsill, with a warm lamp and a steaming mug.',        '{"illo":"rainy_window"}',    'default', null, 'Free for everyone', null, 'rare',      -97),
  ('hd_plate_chrome_stars',   'name_banner',    'Chrome Starfall',      'Liquid-chrome stars tumble across a dreamy Y2K night around a ringed star.',                 '{"illo":"chrome_stars"}',    'default', null, 'Free for everyone', null, 'epic',      -96),
  ('hd_cover_cloud_castle',   'profile_cover',  'Castle in the Clouds', 'A tiny pastel castle drifts on a floating island, its waterfall spilling into candy clouds.', '{"illo":"cloud_castle"}',    'default', null, 'Free for everyone', null, 'epic',      -96),
  ('hd_fx_sakura_storm',      'profile_effect', 'Sakura Storm',         'Petals and whole blossoms swirl across your profile in a soft pink breeze.',                '{"illo":"sakura_storm"}',    'default', null, 'Free for everyone', null, 'epic',      -98),
  ('hd_card_shiba_nap',       'card_frame',     'Shiba Nap',            'A chubby shiba dozes on your card, tail curled, with a bone in her dreams.',                 '{"illo":"shiba_nap"}',       'default', null, 'Free for everyone', null, 'epic',      -96)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
