-- Full-wrap avatar decorations: art that surrounds the whole avatar instead of sitting on top of it.
-- Art lives in src/components/fx/illo/wraps.ts; the row only points at it by key.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('ill_wrap_inferno',      'avatar_frame', 'Inferno',           'A ring of live fire that never goes out.',              '{"illo":"inferno"}',      'badge',   'streak_30',     'Keep a 30-day streak',          null, 'legendary', -60),
  ('ill_wrap_inferno_blue', 'avatar_frame', 'Cold Fire',         'Blue flame, burns hotter than it looks.',               '{"illo":"inferno_blue"}', 'badge',   'streak_7',      'Keep a 7-day streak',           null, 'epic',      -59),
  ('ill_wrap_inferno_void', 'avatar_frame', 'Void Flame',        'Purple fire from somewhere else.',                      '{"illo":"inferno_void"}', 'badge',   'streak_100',    'Keep a 100-day streak',         null, 'legendary', -58),
  ('ill_wrap_circuit',      'avatar_frame', 'Live Circuit',      'Traces light up as current runs around you.',           '{"illo":"circuit"}',      'badge',   'shipped_5',     'Ship 5 projects',               null, 'epic',      -57),
  ('ill_wrap_circuit_cyan', 'avatar_frame', 'Cyan Circuit',      'Cool-blue board traces with pulsing nodes.',            '{"illo":"circuit_cyan"}', 'badge',   'first_ship',    'Ship your first project',       null, 'rare',      -56),
  ('ill_wrap_circuit_gold', 'avatar_frame', 'Gold Circuit',      'Gold-plated traces for people who ship.',               '{"illo":"circuit_gold"}', 'badge',   'got_hired',     'Get hired through Shipyard',    null, 'legendary', -55),
  ('ill_wrap_thorns',       'avatar_frame', 'Thorned Rose',      'Roses and thorns wound all the way round.',             '{"illo":"thorns"}',       'badge',   'endorsed',      'Get endorsed by a member',      null, 'epic',      -54),
  ('ill_wrap_thorns_white', 'avatar_frame', 'White Rose',        'Pale roses on dark vines.',                             '{"illo":"thorns_white"}', 'badge',   'mentor',        'Become a mentor',               null, 'epic',      -53),
  ('ill_wrap_vortex',       'avatar_frame', 'Galaxy Vortex',     'A slow spiral of stars pulling inward.',                '{"illo":"vortex"}',       'badge',   'rank_elite',    'Reach Elite rank',              null, 'legendary', -52),
  ('ill_wrap_vortex_teal',  'avatar_frame', 'Nebula Drift',      'Teal gas and starlight turning around you.',            '{"illo":"vortex_teal"}',  'badge',   'level_expert',  'Reach Expert level',            null, 'epic',      -51),
  ('ill_wrap_frost',        'avatar_frame', 'Frostbite',         'Ice crystals grown in a ring, with drifting snow.',     '{"illo":"frost"}',        'badge',   'game_streak_7', 'Play games 7 days in a row',    null, 'epic',      -50),
  ('ill_wrap_glitch',       'avatar_frame', 'Glitch',            'Your frame keeps corrupting. On purpose.',              '{"illo":"glitch"}',       'badge',   'games_top10',   'Finish top 10 in a game',       null, 'epic',      -49),
  ('ill_wrap_koi',          'avatar_frame', 'Koi Pond',          'Two koi circling, forever.',                            '{"illo":"koi"}',          'badge',   'helper_10',     'Help 10 people',                null, 'rare',      -48),
  ('ill_wrap_eclipse',      'avatar_frame', 'Eclipse',           'A corona of light around a dark sun.',                  '{"illo":"eclipse"}',      'badge',   'season_top10',  'Finish a season in the top 10', null, 'legendary', -47),
  ('ill_wrap_eclipse_cold', 'avatar_frame', 'Cold Eclipse',      'A pale corona, quiet and sharp.',                       '{"illo":"eclipse_cold"}', 'default', null,            'Free for everyone',             null, 'rare',      -46)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort;
