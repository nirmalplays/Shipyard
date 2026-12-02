-- 0031: GPU shader cosmetics (src/components/fx). Nameplates, profile covers, avatar decorations, profile effects and
-- name styles drawn by runtime shaders: art = {"fx": <shader key>, "colors": [hex, hex, hex], "glow"?: true}.
-- One free item per slot so everyone can feel it; the rest unlock with existing badges (granted automatically by the
-- rewards check) or are "Shipyard Team" items granted by admins. Sort 0-15 puts them first in Customize. Idempotent.

insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  -- ---------------------------------------------------------------- nameplates
  ('fx_plate_aurora',   'name_banner', 'Aurora',          'Northern lights drifting behind your name.',  '{"fx":"aurora","colors":["#34D399","#8B5CF6","#06121F"]}', 'default', null,           'Free for everyone',               null, 'rare',      0),
  ('fx_plate_holo',     'name_banner', 'Holo Foil',       'Iridescent foil with a sweeping glint.',      '{"fx":"holo","colors":["#A78BFA","#22D3EE","#111827"]}',   'badge',   'rank_gold',    'Reach Gold rank',                 null, 'epic',      1),
  ('fx_plate_synth',    'name_banner', 'Synthwave',       'Retro sun over a neon grid.',                 '{"fx":"synth","colors":["#7C3AED","#F472B6","#0B0420"]}',  'badge',   'streak_30',    'Keep a 30-day login streak',      null, 'epic',      2),
  ('fx_plate_ember',    'name_banner', 'Inferno',         'Your name on fire.',                          '{"fx":"ember","colors":["#FDE68A","#F97316","#7F1D1D"]}',  'badge',   'streak_100',   'Keep a 100-day login streak',     null, 'legendary', 3),
  ('fx_plate_space',    'name_banner', 'Deep Space',      'A nebula with twinkling stars.',              '{"fx":"space","colors":["#6366F1","#EC4899","#050816"]}',  'badge',   'first_ship',   'Ship your first project',         null, 'rare',      4),
  ('fx_plate_chrome',   'name_banner', 'Liquid Chrome',   'Molten metal that never sits still.',         '{"fx":"chrome","colors":["#C7D2FE","#1E1B4B","#000000"]}', 'badge',   'got_hired',    'Get hired through Shipyard',      null, 'legendary', 5),
  ('fx_plate_circuit',  'name_banner', 'Live Circuit',    'Signals racing along a circuit board.',       '{"fx":"circuit","colors":["#22D3EE","#0EA5E9","#03141C"]}', 'badge',  'shipped_5',    'Ship 5 projects',                 null, 'epic',      6),
  ('fx_plate_rain',     'name_banner', 'Code Rain',       'Falling green glyphs.',                       '{"fx":"rain","colors":["#BBF7D0","#22C55E","#020A04"]}',   'badge',   'helper_50',    'Help 50 people',                  null, 'epic',      7),
  ('fx_plate_ocean',    'name_banner', 'Caustics',        'Sunlight dancing on water.',                  '{"fx":"ocean","colors":["#E0F2FE","#0284C7","#082F49"]}',  'badge',   'mentor',       'Become a mentor',                 null, 'rare',      8),
  ('fx_plate_sakura',   'name_banner', 'Sakura',          'Cherry petals in a soft breeze.',             '{"fx":"sakura","colors":["#FBCFE8","#F9A8D4","#FFFFFF"]}', 'badge',   'endorsed',     'Get endorsed by a squadmate',     null, 'rare',      9),
  ('fx_plate_team',     'name_banner', 'Shipyard Team',   'Certified by the Shipyard team.',             '{"fx":"holo","colors":["#C6F432","#7C5CFF","#0A0A0F"]}',   'admin',   null,           'Granted by the Shipyard team',    null, 'legendary', 10),

  -- ---------------------------------------------------------------- profile covers
  ('fx_cover_aurora',   'profile_cover', 'Aurora Sky',     'Aurora over a starry night.',                '{"fx":"aurora","colors":["#22D3EE","#A78BFA","#020617"]}', 'default', null,           'Free for everyone',               null, 'rare',      0),
  ('fx_cover_synth',    'profile_cover', 'Outrun',         'Neon horizon, endless grid.',                '{"fx":"synth","colors":["#DB2777","#FB923C","#120321"]}',  'badge',   'game_streak_7','Play the daily game 7 days in a row', null, 'epic',  1),
  ('fx_cover_space',    'profile_cover', 'Nebula',         'Drift through a living nebula.',             '{"fx":"space","colors":["#8B5CF6","#22D3EE","#03030A"]}',  'badge',   'first_ship',   'Ship your first project',         null, 'epic',      2),
  ('fx_cover_ember',    'profile_cover', 'Forge',          'Flames rising from the forge.',              '{"fx":"ember","colors":["#FEF3C7","#EA580C","#450A0A"]}',  'badge',   'streak_30',    'Keep a 30-day login streak',      null, 'epic',      3),
  ('fx_cover_holo',     'profile_cover', 'Prism',          'Full holographic foil.',                     '{"fx":"holo","colors":["#F0ABFC","#67E8F9","#0F172A"]}',   'badge',   'rank_elite',   'Reach Elite rank',                null, 'legendary', 4),
  ('fx_cover_circuit',  'profile_cover', 'Mainframe',      'A circuit board humming with data.',         '{"fx":"circuit","colors":["#A3E635","#22C55E","#04110A"]}', 'badge',  'level_shipper','Reach Shipper level in the Skill Check', null, 'rare', 5),
  ('fx_cover_rain',     'profile_cover', 'The Matrix',     'Glyph rain from top to bottom.',             '{"fx":"rain","colors":["#D9F99D","#16A34A","#010703"]}',   'badge',   'level_expert', 'Reach Expert level in the Skill Check', null, 'legendary', 6),
  ('fx_cover_ocean',    'profile_cover', 'Lagoon',         'Light through clear water.',                 '{"fx":"ocean","colors":["#CCFBF1","#14B8A6","#042F2E"]}',  'badge',   'helper_10',    'Help 10 people',                  null, 'uncommon',  7),
  ('fx_cover_chrome',   'profile_cover', 'Mercury',        'Liquid metal.',                              '{"fx":"chrome","colors":["#FDE68A","#78350F","#000000"]}', 'badge',   'got_hired',    'Get hired through Shipyard',      null, 'legendary', 8),
  ('fx_cover_sakura',   'profile_cover', 'Hanami',         'A spring afternoon.',                        '{"fx":"sakura","colors":["#FCE7F3","#FBCFE8","#BE185D"]}', 'badge',   'squad_founder','Found a squad',                   null, 'rare',      9),

  -- ---------------------------------------------------------------- avatar decorations
  ('fx_deco_neon',      'avatar_frame', 'Neon Halo',       'A buzzing neon ring.',                       '{"fx":"neon","colors":["#22D3EE","#A855F7"]}',             'default', null,           'Free for everyone',               null, 'rare',      0),
  ('fx_deco_flame',     'avatar_frame', 'Hellfire',        'Live flames licking your avatar.',           '{"fx":"flame","colors":["#FEF08A","#F97316","#991B1B"]}',  'badge',   'streak_100',   'Keep a 100-day login streak',     null, 'legendary', 1),
  ('fx_deco_blueflame', 'avatar_frame', 'Blue Flame',      'Burns hotter than the rest.',                '{"fx":"flame","colors":["#E0F2FE","#38BDF8","#1E3A8A"]}',  'badge',   'streak_30',    'Keep a 30-day login streak',      null, 'epic',      2),
  ('fx_deco_holo',      'avatar_frame', 'Holo Ring',       'Iridescent ring with sparkles.',             '{"fx":"holo","colors":["#F0ABFC","#67E8F9"]}',             'badge',   'rank_gold',    'Reach Gold rank',                 null, 'epic',      3),
  ('fx_deco_orbit',     'avatar_frame', 'Orbit',           'Three comets circling you.',                 '{"fx":"orbit","colors":["#FDE047","#F472B6","#6366F1"]}',  'badge',   'first_ship',   'Ship your first project',         null, 'rare',      4),
  ('fx_deco_lightning', 'avatar_frame', 'Storm',           'Crackling lightning.',                       '{"fx":"lightning","colors":["#FFFFFF","#818CF8"]}',        'badge',   'games_top10',  'Finish top 10 in daily games',    null, 'epic',      5),
  ('fx_deco_galaxy',    'avatar_frame', 'Galaxy',          'A spiral galaxy around you.',                '{"fx":"galaxy","colors":["#C084FC","#38BDF8","#1E1B4B"]}', 'badge',   'season_top10', 'Finish a season in the top 10',   null, 'legendary', 6),
  ('fx_deco_glitch',    'avatar_frame', 'Glitch',          'RGB split and scanlines.',                   '{"fx":"glitch","colors":["#F43F5E","#22D3EE"]}',           'badge',   'helper_100',   'Help 100 people',                 null, 'epic',      7),
  ('fx_deco_frost',     'avatar_frame', 'Frostbite',       'Ice crystals growing at the edge.',          '{"fx":"frost","colors":["#FFFFFF","#7DD3FC"]}',            'badge',   'first_interview','Land your first interview',     null, 'rare',      8),
  ('fx_deco_gold',      'avatar_frame', 'Gold Neon',       'Gold, glowing.',                             '{"fx":"neon","colors":["#FDE047","#F59E0B"]}',             'badge',   'master_mentor','Become a master mentor',          null, 'legendary', 9),
  ('fx_deco_team',      'avatar_frame', 'Shipyard Team',   'Certified by the Shipyard team.',            '{"fx":"orbit","colors":["#C6F432","#7C5CFF","#C6F432"]}',  'admin',   null,           'Granted by the Shipyard team',    null, 'legendary', 10),

  -- ---------------------------------------------------------------- profile effects
  ('fx_eff_sparkles',   'profile_effect', 'Sparkles',      'Stars twinkling across your card.',          '{"fx":"sparkles","colors":["#FFFFFF","#FDE68A"]}',         'default', null,           'Free for everyone',               null, 'rare',      0),
  ('fx_eff_snow',       'profile_effect', 'Snowfall',      'Soft snow, three layers deep.',              '{"fx":"snow","colors":["#FFFFFF"]}',                       'badge',   'streak_7',     'Keep a 7-day login streak',       null, 'uncommon',  1),
  ('fx_eff_embers',     'profile_effect', 'Embers',        'Sparks drifting up.',                        '{"fx":"embers","colors":["#FDE68A","#F97316"]}',           'badge',   'streak_30',    'Keep a 30-day login streak',      null, 'epic',      2),
  ('fx_eff_fireflies',  'profile_effect', 'Fireflies',     'Little lights wandering around.',            '{"fx":"fireflies","colors":["#FEF08A","#A3E635"]}',        'badge',   'pool_regular', 'Be a regular in The Pool',        null, 'rare',      3),
  ('fx_eff_starfall',   'profile_effect', 'Starfall',      'Shooting stars across the night.',           '{"fx":"starfall","colors":["#FFFFFF","#93C5FD"]}',         'badge',   'first_ship',   'Ship your first project',         null, 'epic',      4),
  ('fx_eff_petals',     'profile_effect', 'Petal Drift',   'Cherry blossoms tumbling past.',             '{"fx":"petals","colors":["#FBCFE8","#F472B6"]}',           'badge',   'endorsed',     'Get endorsed by a squadmate',     null, 'rare',      5),
  ('fx_eff_bubbles',    'profile_effect', 'Bubbles',       'Bubbles rising.',                            '{"fx":"bubbles","colors":["#E0F2FE","#38BDF8"]}',          'badge',   'helper_10',    'Help 10 people',                  null, 'uncommon',  6),
  ('fx_eff_rain',       'profile_effect', 'Code Rain',     'Glyphs falling over your card.',             '{"fx":"rain","colors":["#BBF7D0","#22C55E"]}',             'badge',   'level_expert', 'Reach Expert level in the Skill Check', null, 'legendary', 7),
  ('fx_eff_confetti',   'profile_effect', 'Confetti',      'Celebrate, always.',                         '{"fx":"confetti","colors":["#C6F432","#7C5CFF","#F472B6"]}','badge',  'got_hired',    'Get hired through Shipyard',      null, 'legendary', 8),
  ('fx_eff_hearts',     'profile_effect', 'Hearts',        'Spread the love.',                           '{"fx":"hearts","colors":["#FB7185","#F472B6"]}',           'badge',   'helper_50',    'Help 50 people',                  null, 'epic',      9),

  -- ---------------------------------------------------------------- name styles (painted names)
  ('fx_name_sweep',     'name_colour', 'Gradient Sweep',   'A gradient that flows through your name.',   '{"fx":"sweep","colors":["#22D3EE","#A855F7","#F472B6"]}',  'default', null,           'Free for everyone',               null, 'rare',      0),
  ('fx_name_neon',      'name_colour', 'Neon Sign',        'Glowing tubes of light.',                    '{"fx":"sweep","colors":["#F0ABFC","#E879F9","#FFFFFF"],"glow":true}', 'badge', 'first_post', 'Write your first post', null, 'rare', 1),
  ('fx_name_fire',      'name_colour', 'Fire',             'Your name, burning.',                        '{"fx":"fire","colors":["#FEF08A","#F97316","#B91C1C"],"glow":true}', 'badge', 'streak_100', 'Keep a 100-day login streak', null, 'legendary', 2),
  ('fx_name_holo',      'name_colour', 'Holographic',      'Shifts colour as it moves.',                 '{"fx":"holo","colors":["#A78BFA","#22D3EE"]}',             'badge',   'rank_gold',    'Reach Gold rank',                 null, 'epic',      3),
  ('fx_name_chrome',    'name_colour', 'Chrome',           'Polished metal lettering.',                  '{"fx":"chrome","colors":["#E0E7FF","#312E81"]}',           'badge',   'rank_elite',   'Reach Elite rank',                null, 'legendary', 4),
  ('fx_name_gold',      'name_colour', 'Gold Foil',        'Stamped in gold leaf.',                      '{"fx":"gold","colors":["#FDE68A","#B45309","#FFFBEB"],"glow":true}', 'badge', 'got_hired', 'Get hired through Shipyard', null, 'legendary', 5),
  ('fx_name_toxic',     'name_colour', 'Toxic',            'Radioactive green glow.',                    '{"fx":"sweep","colors":["#BEF264","#22C55E","#ECFCCB"],"glow":true}', 'badge', 'skill_check', 'Take the Skill Check', null, 'uncommon', 6),
  ('fx_name_ice',       'name_colour', 'Ice',              'Cold, crisp and blue.',                      '{"fx":"chrome","colors":["#FFFFFF","#0369A1"],"glow":true}', 'badge',  'game_streak_30','Play the daily game 30 days in a row', null, 'epic', 7),
  ('fx_name_team',      'name_colour', 'Shipyard Team',    'Certified by the Shipyard team.',            '{"fx":"sweep","colors":["#C6F432","#7C5CFF","#FFFFFF"],"glow":true}', 'admin', null, 'Granted by the Shipyard team', null, 'legendary', 8)
on conflict (id) do update set type = excluded.type, name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text, rarity = excluded.rarity, sort = excluded.sort;

-- Members who already hold the badges get the new items now (later holders get them from the rewards check).
insert into public.user_cosmetics (user_id, cosmetic_id, source)
  select ub.user_id, c.id, 'badge' from public.cosmetics c join public.user_badges ub on ub.badge_id = c.unlock_badge
  where c.id like 'fx\_%' and c.unlock_kind = 'badge'
on conflict do nothing;
