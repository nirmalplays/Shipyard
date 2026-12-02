-- 0020: More cosmetics, animated and static, each tied to something real you did:
-- shipping projects, getting placed, mentoring, streaks, helping, games, seasons, ambassador tiers, Skill Check level.
-- "Shipyard Team" items are certified: only admins grant them. Every non-admin item unlocks with a badge, so the badge
-- engine (0010 evaluate_badges) hands them out automatically. Idempotent.

insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  -- ---------------------------------------------------------------- nameplates (name banners)
  ('v2_plate_first_post', 'name_banner', 'First Words',     'Your first post on Shipyard.',               '{"color":"navy","pattern":"dots"}',                    'badge', 'first_post',       'Publish your first post',          null, 'common',    30),
  ('v2_plate_interview',  'name_banner', 'Shortlisted',     'You landed an interview.',                    '{"color":"blue","pattern":"lines"}',                   'badge', 'first_interview',  'Share an interview win',           null, 'uncommon',  31),
  ('v2_plate_gig',        'name_banner', 'Paid Gig',        'Your first paid gig.',                        '{"color":"teal","pattern":"chevrons"}',                'badge', 'first_gig',        'Share a first-gig win',            null, 'rare',      32),
  ('v2_plate_launch',     'name_banner', 'Launch Trail',    'Chevrons that keep moving forward.',          '{"color":"violet","pattern":"chevrons","animated":true}', 'badge', 'first_ship',    'Ship your first project',          null, 'rare',      33),
  ('v2_plate_release',    'name_banner', 'Release Train',   'Five launches and counting.',                 '{"color":"gold","pattern":"chevrons","animated":true}',   'badge', 'shipped_5',     'Ship 5 projects',                  null, 'epic',      34),
  ('v2_plate_hired',      'name_banner', 'Offer Accepted',  'Stars for the day you got placed.',           '{"color":"gold","pattern":"stars","animated":true}',      'badge', 'got_hired',     'Get hired and share the win',      null, 'epic',      35),
  ('v2_plate_mentor',     'name_banner', 'Mentor Signal',   'A steady wave for people who teach.',         '{"color":"teal","pattern":"waves","animated":true}',      'badge', 'mentor',        'Become a mentor',                  null, 'epic',      36),
  ('v2_plate_master',     'name_banner', 'Master Mentor',   'For mentors who levelled up 50 learners.',    '{"color":"violet","pattern":"stars","animated":true}',    'badge', 'master_mentor', 'Become a Master Mentor',           null, 'legendary', 37),
  ('v2_plate_century',    'name_banner', 'Hundred Days',    '100 days without breaking the streak.',       '{"color":"rose","pattern":"lines","animated":true}',      'badge', 'streak_100',    'Keep a 100-day login streak',      null, 'epic',      38),
  ('v2_plate_pillar',     'name_banner', 'Pillar',          'You helped 100 people.',                      '{"color":"green","pattern":"dots","animated":true}',      'badge', 'helper_100',    'Get 100 Helpful marks',            null, 'legendary', 39),
  ('v2_plate_season',     'name_banner', 'Season Top 10',   'Top 10 of a Shipyard season.',                '{"color":"gold","pattern":"stars","animated":true}',      'badge', 'season_top10',  'Finish a season in the top 10',    null, 'legendary', 40),
  ('v2_plate_ambassador', 'name_banner', 'Campus Gold',     'Gold-tier campus ambassador.',                '{"color":"gold","pattern":"waves","animated":true}',      'badge', 'ambassador_gold', 'Reach Gold ambassador tier',     null, 'legendary', 41),
  ('v2_plate_team',       'name_banner', 'Shipyard Team',   'Certified: the people who run Shipyard.',     '{"color":"violet","pattern":"circuit","animated":true}',  'admin', null,            'Certified by the Shipyard team',   null, 'legendary', 42),
  -- ---------------------------------------------------------------- avatar decorations (frames)
  ('v2_frame_expert',     'avatar_frame', 'Expert',          'Skill Check: Expert level.',                 '{"color":"violet","style":"solid"}',                   'badge', 'level_expert',     'Reach Expert in the Skill Check',  null, 'rare',      30),
  ('v2_frame_campus',     'avatar_frame', 'Campus Silver',   'Silver-tier campus ambassador.',             '{"color":"silver","style":"dashed"}',                  'badge', 'ambassador_silver', 'Reach Silver ambassador tier',    null, 'rare',      31),
  ('v2_frame_hired',      'avatar_frame', 'Offer Ring',      'Gold orbit for getting placed.',             '{"color":"gold","style":"orbit","animated":true}',      'badge', 'got_hired',        'Get hired and share the win',      null, 'epic',      32),
  ('v2_frame_wheel',      'avatar_frame', 'Ship Wheel',      'For five shipped projects.',                 '{"color":"gold","style":"ticks","animated":true}',      'badge', 'shipped_5',        'Ship 5 projects',                  null, 'epic',      33),
  ('v2_frame_halo',       'avatar_frame', 'Mentor Halo',     'A calm orbit for mentors.',                  '{"color":"teal","style":"orbit","animated":true}',      'badge', 'mentor',           'Become a mentor',                  null, 'epic',      34),
  ('v2_frame_master',     'avatar_frame', 'Master Glow',     'A pulsing double ring.',                     '{"color":"violet","style":"double","animated":true}',   'badge', 'master_mentor',    'Become a Master Mentor',           null, 'legendary', 35),
  ('v2_frame_year',       'avatar_frame', 'Year of Code',    '365 days. Respect.',                         '{"color":"rose","style":"ticks","animated":true}',      'badge', 'streak_365',       'Keep a 365-day login streak',      null, 'legendary', 36),
  ('v2_frame_arcade',     'avatar_frame', 'Arcade',          'Top 10 in the daily games.',                 '{"color":"green","style":"pixel","animated":true}',     'badge', 'games_top10',      'Finish top 10 in the games',       null, 'epic',      37),
  ('v2_frame_team',       'avatar_frame', 'Shipyard Team',   'Certified: the people who run Shipyard.',   '{"color":"violet","style":"orbit","animated":true}',    'admin', null,               'Certified by the Shipyard team',   null, 'legendary', 38),
  -- ---------------------------------------------------------------- profile covers
  ('v2_cover_expert',     'profile_cover', 'Honeycomb',      'Skill Check: Expert level.',                 '{"color":"navy","pattern":"hex"}',                     'badge', 'level_expert',     'Reach Expert in the Skill Check',  null, 'rare',      30),
  ('v2_cover_hired',      'profile_cover', 'Offer Night',    'Drifting stars for getting placed.',         '{"color":"gold","pattern":"stars","animated":true}',   'badge', 'got_hired',        'Get hired and share the win',      null, 'epic',      31),
  ('v2_cover_shipyard',   'profile_cover', 'Dry Dock',       'Five ships launched.',                       '{"color":"teal","pattern":"hex","animated":true}',     'badge', 'shipped_5',        'Ship 5 projects',                  null, 'epic',      32),
  ('v2_cover_master',     'profile_cover', 'Mainframe',      'Circuit board for Master Mentors.',          '{"color":"violet","pattern":"circuit","animated":true}', 'badge', 'master_mentor',  'Become a Master Mentor',           null, 'legendary', 33),
  ('v2_cover_streak',     'profile_cover', 'Long Haul',      '100 days in a row.',                         '{"color":"rose","pattern":"waves","animated":true}',   'badge', 'streak_100',       'Keep a 100-day login streak',      null, 'epic',      34),
  ('v2_cover_team',       'profile_cover', 'Shipyard HQ',    'Certified: the people who run Shipyard.',    '{"color":"violet","pattern":"grid","animated":true}',  'admin', null,               'Certified by the Shipyard team',   null, 'legendary', 35),
  -- ---------------------------------------------------------------- name colours
  ('v2_colour_teal',      'name_colour', 'Mentor Teal',      'For mentors.',                               '{"color":"teal"}',                                     'badge', 'submentor',        'Become a sub-mentor',              null, 'rare',      30),
  ('v2_colour_rose',      'name_colour', 'Streak Rose',      '30 days in a row.',                          '{"color":"rose"}',                                     'badge', 'streak_30',        'Keep a 30-day login streak',       null, 'uncommon',  31),
  ('v2_colour_green',     'name_colour', 'Helper Green',     '50 Helpful marks.',                          '{"color":"green"}',                                    'badge', 'helper_50',        'Get 50 Helpful marks',             null, 'rare',      32)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art, unlock_kind = excluded.unlock_kind,
  unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text, rarity = excluded.rarity, sort = excluded.sort;

-- Re-tie effects to real achievements (they were admin-only in 0019).
update public.cosmetics set unlock_kind = 'badge', unlock_badge = 'got_hired', unlock_text = 'Get hired and share the win' where id = 'fx_confetti';
update public.cosmetics set unlock_kind = 'badge', unlock_badge = 'streak_100', unlock_text = 'Keep a 100-day login streak' where id = 'fx_snow';
update public.cosmetics set unlock_kind = 'badge', unlock_badge = 'master_mentor', unlock_text = 'Become a Master Mentor' where id = 'font_spaced';

-- Anyone who already holds the badge gets the matching items now.
insert into user_cosmetics (user_id, cosmetic_id, source)
  select ub.user_id, c.id, 'badge' from cosmetics c join user_badges ub on ub.badge_id = c.unlock_badge
  where c.unlock_kind = 'badge' and c.unlock_badge is not null
on conflict do nothing;
