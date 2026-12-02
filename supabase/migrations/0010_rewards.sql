-- 0010: Rewards. Badges (catalog + awards), Rep ranks, seasons, cosmetics (banners, frames, covers, name colours,
-- titles), leaderboards, campus ambassadors (applications, invite codes, referrals, events, benchmark tiers),
-- mentor tiers and Pro perks. Source: docs/prd.md modules 7, 9, 11; docs/ui-motion-spec.md "Rewards, cosmetics and streaks".
--
-- One coherent model:
--   * Rep rank (community standing): Rookie < 250, Silver 250+, Gold 1000+, Elite 3000+ AND one shipped project.
--   * Skill level (Explorer..Expert) only comes from the Skill Check and is separate.
-- Everything is awarded on the server from real rows. Clients can read, equip what they own, and apply; nothing else.
-- Idempotent: safe to re-run.

-- ================================================================ indexes used by the reward metrics
create index if not exists messages_sender_idx on public.messages(sender_id, created_at desc);
create index if not exists posts_author_idx on public.posts(author_id, created_at desc);
create index if not exists comments_author_idx on public.comments(author_id, created_at desc);
create index if not exists rep_events_user_idx on public.rep_events(user_id, created_at desc);
create index if not exists rep_events_created_idx on public.rep_events(created_at);

-- ================================================================ profile columns (server-written only)
alter table public.profiles
  add column if not exists equipped_banner text,
  add column if not exists equipped_frame text,
  add column if not exists equipped_cover text,
  add column if not exists equipped_colour text,
  add column if not exists equipped_title text,
  add column if not exists pro_until timestamptz,
  add column if not exists ambassador_tier text,
  add column if not exists mentor_tier text,
  add column if not exists rewards_checked_at timestamptz;

-- Members can't set their own cosmetics, title, Pro, tiers or badges (only the SECURITY DEFINER functions below can).
create or replace function public.protect_reward_fields() returns trigger
language plpgsql as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.equipped_banner := null; new.equipped_frame := null; new.equipped_cover := null; new.equipped_colour := null;
      new.equipped_title := null; new.pro_until := null; new.ambassador_tier := null; new.mentor_tier := null;
      new.rewards_checked_at := null; new.title := ''; new.badges := '{}';
    else
      new.equipped_banner := old.equipped_banner; new.equipped_frame := old.equipped_frame; new.equipped_cover := old.equipped_cover;
      new.equipped_colour := old.equipped_colour; new.equipped_title := old.equipped_title; new.pro_until := old.pro_until;
      new.ambassador_tier := old.ambassador_tier; new.mentor_tier := old.mentor_tier; new.rewards_checked_at := old.rewards_checked_at;
      new.title := old.title; new.badges := old.badges;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect_rewards on public.profiles;
create trigger profiles_protect_rewards before insert or update on public.profiles for each row execute function public.protect_reward_fields();

-- heartbeat() and submit_skill_check() (older migrations) append badge names; keep the array free of duplicates.
create or replace function public.dedupe_badges() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' or new.badges is distinct from old.badges then
    new.badges := coalesce(array(select b from unnest(new.badges) with ordinality u(b, i) group by b order by min(i)), '{}');
  end if;
  return new;
end $$;
drop trigger if exists profiles_zz_dedupe_badges on public.profiles;
create trigger profiles_zz_dedupe_badges before insert or update of badges on public.profiles for each row execute function public.dedupe_badges();

-- ================================================================ ranks
create or replace function public.rank_for(p_rep int, p_shipped int default 0) returns text
language sql immutable set search_path = public as $$
  select case when p_rep >= 3000 and p_shipped >= 1 then 'Elite' when p_rep >= 1000 then 'Gold' when p_rep >= 250 then 'Silver' else 'Rookie' end
$$;
create or replace function public.rank_level(p_rank text) returns int
language sql immutable set search_path = public as $$
  select case p_rank when 'Silver' then 1 when 'Gold' then 2 when 'Elite' then 3 else 0 end
$$;
create or replace function public.skill_rank(p_level text) returns int
language sql immutable set search_path = public as $$
  select case p_level when 'Explorer' then 1 when 'Builder' then 2 when 'Shipper' then 3 when 'Expert' then 4 else 0 end
$$;

-- ================================================================ seasons (quarterly, IST)
create table if not exists public.seasons (
  id         text primary key,             -- '2026-Q4'
  name       text not null,
  starts_on  date not null,
  ends_on    date not null,
  closed_at  timestamptz
);
create table if not exists public.season_results (
  season_id  text not null references public.seasons(id) on delete cascade,
  user_id    text not null references public.profiles(id) on delete cascade,
  rep        int not null,
  place   int not null,
  rank       text not null,
  created_at timestamptz not null default now(),
  primary key (season_id, user_id)
);

create or replace function public._ist_start(d date) returns timestamptz
language sql immutable set search_path = public as $$ select d::timestamp at time zone 'Asia/Kolkata' $$;
create or replace function public._season_start(d date default null) returns date
language sql stable set search_path = public as $$ select date_trunc('quarter', coalesce(d, public.today_ist()))::date $$;
create or replace function public._season_id(d date default null) returns text
language sql stable set search_path = public as $$
  select to_char(public._season_start(d), 'YYYY') || '-Q' || extract(quarter from public._season_start(d))::int
$$;
create or replace function public._ensure_season() returns text
language plpgsql security definer set search_path = public as $$
declare s date := _season_start(); sid text := _season_id();
begin
  insert into seasons (id, name, starts_on, ends_on)
  values (sid, 'Season ' || replace(sid, '-', ' '), s, (s + interval '3 months' - interval '1 day')::date)
  on conflict (id) do nothing;
  return sid;
end $$;

-- ================================================================ badges
create table if not exists public.badges_catalog (
  id          text primary key,
  name        text not null,
  description text not null,
  category    text not null check (category in ('community', 'learning', 'building', 'games', 'streaks', 'mentor', 'ambassador', 'hiring')),
  tier        text not null check (tier in ('bronze', 'silver', 'gold', 'elite')),
  how         text not null,
  rarity      text not null check (rarity in ('common', 'uncommon', 'rare', 'epic', 'legendary')),
  icon        text not null,
  metric      text,          -- key in _reward_metrics(); null = awarded by a job or an admin
  target      int,
  notify      boolean not null default true,
  sort        int not null default 0
);
create unique index if not exists badges_catalog_name_idx on public.badges_catalog(name);
create table if not exists public.user_badges (
  user_id    text not null references public.profiles(id) on delete cascade,
  badge_id   text not null references public.badges_catalog(id) on delete cascade,
  awarded_at timestamptz not null default now(),
  source     text not null default 'auto',
  primary key (user_id, badge_id)
);
create index if not exists user_badges_badge_idx on public.user_badges(badge_id);

insert into public.badges_catalog (id, name, description, category, tier, how, rarity, icon, metric, target, notify, sort) values
  ('first_post',        'First Post',        'Said something worth reading.',                  'community',  'bronze', 'Publish your first post in the feed or a Thread.',            'common',    'pen-line',        'posts',              1,    true,  10),
  ('first_helpful',     'First Helpful',     'Someone marked your answer Helpful.',             'community',  'bronze', 'Get a Helpful reaction on an answer or post.',                'common',    'hand-helping',    'helpful',            1,    true,  11),
  ('helper_10',         'Helper x10',        'Ten answers people found Helpful.',               'community',  'silver', 'Get 10 answers marked Helpful.',                              'uncommon',  'hand-helping',    'helpful',            10,   true,  12),
  ('helper_50',         'Helper x50',        'Fifty Helpful answers. People look for you.',     'community',  'gold',   'Get 50 answers marked Helpful.',                              'rare',      'hand-helping',    'helpful',            50,   true,  13),
  ('helper_100',        '100 People Helped', 'A hundred Helpful answers.',                      'community',  'elite',  'Get 100 answers marked Helpful.',                             'epic',      'heart-handshake', 'helpful',            100,  true,  14),
  ('pool_regular',      'Pool Regular',      'A familiar name in The Pool.',                    'community',  'bronze', 'Talk in The Pool on 7 different days.',                       'common',    'waves',           'pool_days',          7,    true,  15),
  ('rank_silver',       'Silver Rank',       'Reached Silver.',                                 'community',  'silver', 'Reach 250 Rep.',                                              'uncommon',  'shield',          'rank_level',         1,    true,  16),
  ('rank_gold',         'Gold Rank',         'Reached Gold.',                                   'community',  'gold',   'Reach 1,000 Rep.',                                            'rare',      'shield',          'rank_level',         2,    true,  17),
  ('rank_elite',        'Elite',             'Reached Elite.',                                  'community',  'elite',  'Reach 3,000 Rep with at least one shipped project.',          'legendary', 'crown',           'rank_level',         3,    true,  18),
  ('season_top10',      'Season Top 10',     'Finished a season in the top 10.',                'community',  'elite',  'Finish a season in the top 10 by season Rep.',                'legendary', 'trophy',          null,                 null, true,  19),
  ('first_ship',        'First Ship',        'Shipped a real project.',                         'building',   'bronze', 'Publish your first project (solo or with a squad).',          'uncommon',  'rocket',          'projects',           1,    true,  20),
  ('shipped_5',         'Shipped 5',         'Five projects out in the world.',                 'building',   'gold',   'Ship 5 projects.',                                            'rare',      'rocket',          'projects',           5,    true,  21),
  ('squad_founder',     'Squad Founder',     'Started a squad.',                                'building',   'bronze', 'Start a squad.',                                              'common',    'users',           'squads_owned',       1,    true,  22),
  ('endorsed',          'Endorsed',          'Squadmates vouched for you.',                     'building',   'silver', 'Get 3 endorsements from squadmates.',                         'uncommon',  'thumbs-up',       'endorsements',       3,    true,  23),
  ('skill_check',       'Skill Check',       'Took the Skill Check.',                           'learning',   'bronze', 'Take the Skill Check.',                                       'common',    'clipboard-check', 'skill_rank',         1,    true,  30),
  ('level_shipper',     'Shipper Level',     'Scored Shipper in the Skill Check.',              'learning',   'gold',   'Reach Shipper level in the Skill Check.',                     'rare',      'gauge',           'skill_rank',         3,    true,  31),
  ('level_expert',      'Expert Level',      'Scored Expert in the Skill Check.',               'learning',   'elite',  'Reach Expert level in the Skill Check.',                      'epic',      'gauge',           'skill_rank',         4,    true,  32),
  ('streak_7',          '7-day streak',      'Seven days in a row.',                            'streaks',    'bronze', 'Open the app and do one thing 7 days in a row.',              'common',    'flame',           'best_login_streak',  7,    false, 40),
  ('streak_30',         '30-day streak',     'A month without missing a day.',                  'streaks',    'silver', 'Keep a 30-day login streak.',                                 'uncommon',  'flame',           'best_login_streak',  30,   false, 41),
  ('streak_100',        '100-Day Grinder',   'A hundred days straight.',                        'streaks',    'gold',   'Keep a 100-day login streak.',                                'epic',      'flame',           'best_login_streak',  100,  false, 42),
  ('streak_365',        '365-day streak',    'A full year, every single day.',                  'streaks',    'elite',  'Keep a 365-day login streak.',                                'legendary', 'flame',           'best_login_streak',  365,  false, 43),
  ('game_points_500',   'Arcade 500',        '500 points from the daily games.',                'games',      'silver', 'Earn 500 points in the daily games.',                         'uncommon',  'gamepad-2',       'game_points',        500,  true,  50),
  ('game_streak_7',     'Puzzle Week',       'Solved the daily games 7 days running.',          'games',      'silver', 'Solve a daily game 7 days in a row.',                         'uncommon',  'puzzle',          'game_streak',        7,    true,  51),
  ('game_streak_30',    'Puzzle Month',      'Solved the daily games 30 days running.',         'games',      'gold',   'Solve a daily game 30 days in a row.',                        'epic',      'puzzle',          'game_streak',        30,   true,  52),
  ('games_top10',       'Weekly Top 10',     'Top 10 on the weekly games leaderboard.',         'games',      'gold',   'Finish a week in the top 10 of the games leaderboard.',       'rare',      'trophy',          'games_top10',        1,    true,  53),
  ('first_class',       'First Class Taught','Taught a live class.',                            'mentor',     'silver', 'Teach your first live class.',                                'uncommon',  'presentation',    'classes_taught',     1,    true,  60),
  ('submentor',         'Sub-mentor',        'Helps a mentor run a Learning Pod.',              'mentor',     'silver', 'Become a sub-mentor in a Learning Pod.',                      'uncommon',  'graduation-cap',  'mentor_rank',        1,    true,  61),
  ('mentor',            'Mentor',            'Mentors a Learning Pod.',                         'mentor',     'gold',   'Become a mentor (Shipper level, 300 Rep, offer to mentor).',  'rare',      'graduation-cap',  'mentor_rank',        2,    true,  62),
  ('gold_mentor',       'Gold Mentor',       'Three months of mentoring, 10 learners up.',      'mentor',     'gold',   'Mentor for 3 months and level up 10 learners.',               'epic',      'star',            'mentor_rank',        3,    true,  63),
  ('master_mentor',     'Master Mentor',     'Six months, 50 learners levelled up.',            'mentor',     'elite',  'Mentor for 6 months and level up 50 learners.',               'legendary', 'star',            'mentor_rank',        4,    true,  64),
  ('ambassador',        'Campus Ambassador', 'Runs Shipyard at their college.',                 'ambassador', 'bronze', 'Apply and get approved as a campus ambassador.',              'uncommon',  'flag',            'ambassador_rank',    1,    true,  70),
  ('ambassador_bronze', 'Bronze Ambassador', '25 active referrals and 2 events.',               'ambassador', 'bronze', '25 referred members active after 14 days + 2 verified events in a season.', 'rare', 'flag', 'ambassador_rank', 2, true, 71),
  ('ambassador_silver', 'Silver Ambassador', '75 active referrals, 5 events, top-20 college.',  'ambassador', 'silver', '75 active referrals + 5 verified events + college in the top 20.', 'epic', 'flag', 'ambassador_rank', 3, true, 72),
  ('ambassador_gold',   'Gold Ambassador',   '200 active referrals, 10 events, top-5 college.', 'ambassador', 'gold',   '200 active referrals + 10 verified events + college in the top 5.', 'legendary', 'flag', 'ambassador_rank', 4, true, 73),
  ('first_interview',   'Interview Landed',  'Got an interview.',                               'hiring',     'bronze', 'Share an Interview win.',                                     'common',    'calendar-check',  'wins_interview',     1,    true,  80),
  ('first_gig',         'First Gig',         'Landed a paid gig.',                              'hiring',     'silver', 'Share a Gig win.',                                            'uncommon',  'briefcase',       'wins_gig',           1,    true,  81),
  ('got_hired',         'Got Hired',         'Made it.',                                        'hiring',     'gold',   'Share a Got hired win.',                                      'rare',      'badge-check',     'wins_job',           1,    true,  82)
on conflict (id) do update set name = excluded.name, description = excluded.description, category = excluded.category, tier = excluded.tier,
  how = excluded.how, rarity = excluded.rarity, icon = excluded.icon, metric = excluded.metric, target = excluded.target,
  notify = excluded.notify, sort = excluded.sort;

-- ================================================================ cosmetics (all drawn in code from `art`; no images)
create table if not exists public.cosmetics (
  id           text primary key,
  type         text not null check (type in ('name_banner', 'avatar_frame', 'profile_cover', 'name_colour', 'title')),
  name         text not null,
  description  text not null default '',
  art          jsonb not null default '{}',     -- { color: palette key, pattern | style, animated }
  unlock_kind  text not null check (unlock_kind in ('default', 'badge', 'rank', 'streak', 'role', 'season', 'admin')),
  unlock_badge text references public.badges_catalog(id),   -- every non-default, non-admin rule is a badge
  unlock_text  text not null,
  hold_rule    text,      -- top-tier animated rewards need the tier to be held: 'ambassador_silver' | 'gold_mentor'
  rarity       text not null default 'common',
  sort         int not null default 0
);
create table if not exists public.user_cosmetics (
  user_id     text not null references public.profiles(id) on delete cascade,
  cosmetic_id text not null references public.cosmetics(id) on delete cascade,
  earned_at   timestamptz not null default now(),
  source      text not null default 'badge',
  primary key (user_id, cosmetic_id)
);

insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  -- name banners
  ('banner_silver',     'name_banner', 'Silver Strip',      'A silver strip behind your name.',       '{"color":"silver","pattern":"lines"}',    'rank',   'rank_silver',       'Reach Silver rank (250 Rep)', null, 'uncommon', 10),
  ('banner_gold',       'name_banner', 'Gold Strip',        'A gold strip behind your name.',         '{"color":"gold","pattern":"lines"}',      'rank',   'rank_gold',         'Reach Gold rank (1,000 Rep)', null, 'rare', 11),
  ('banner_elite',      'name_banner', 'Elite Strip',       'Only Elite members wear this.',          '{"color":"violet","pattern":"stars"}',    'rank',   'rank_elite',        'Reach Elite rank', null, 'legendary', 12),
  ('banner_helper',     'name_banner', 'Helper Teal',       'For people who answer.',                 '{"color":"teal","pattern":"dots"}',       'badge',  'helper_50',         'Get 50 answers marked Helpful', null, 'rare', 13),
  ('banner_ship',       'name_banner', 'Ship Log',          'Five projects shipped.',                 '{"color":"navy","pattern":"waves"}',      'badge',  'shipped_5',         'Ship 5 projects', null, 'rare', 14),
  ('banner_streak_365', 'name_banner', 'Unbroken',          'A year without missing a day.',          '{"color":"gold","pattern":"chevrons"}',   'streak', 'streak_365',        'Keep a 365-day login streak', null, 'legendary', 15),
  ('banner_mentor',     'name_banner', 'Mentor Gold',       'The mentor banner.',                     '{"color":"gold","pattern":"dots"}',       'role',   'mentor',            'Become a mentor', null, 'rare', 16),
  ('banner_amb_bronze', 'name_banner', 'Bronze Ambassador', 'Bronze ambassador banner.',              '{"color":"bronze","pattern":"chevrons"}', 'role',   'ambassador_bronze', 'Reach Bronze Ambassador (25 active referrals + 2 events)', null, 'rare', 17),
  ('banner_amb_blue',   'name_banner', 'Ambassador Blue',   'Silver ambassador banner.',              '{"color":"blue","pattern":"chevrons"}',   'role',   'ambassador_silver', 'Reach Silver Ambassador (75 + 5 events + top-20 college)', null, 'epic', 18),
  ('banner_amb_gold',   'name_banner', 'Gold Ambassador',   'Gold ambassador banner.',                '{"color":"gold","pattern":"chevrons"}',   'role',   'ambassador_gold',   'Reach Gold Ambassador (200 + 10 events + top-5 college)', null, 'legendary', 19),
  ('banner_hired',      'name_banner', 'Made It',           'Got hired.',                             '{"color":"green","pattern":"lines"}',     'badge',  'got_hired',         'Share a Got hired win', null, 'rare', 20),
  ('banner_season',     'name_banner', 'Season Champion',   'Top 10 of a season.',                    '{"color":"gold","pattern":"stars"}',      'season', 'season_top10',      'Finish a season in the top 10', null, 'legendary', 21),
  -- avatar frames
  ('frame_bronze',      'avatar_frame', 'Bronze Ring',       'A week-long streak.',                   '{"color":"bronze","style":"solid"}',                'streak', 'streak_7',          'Keep a 7-day login streak', null, 'common', 30),
  ('frame_silver',      'avatar_frame', 'Silver Ring',       'A month-long streak.',                  '{"color":"silver","style":"dashed"}',               'streak', 'streak_30',         'Keep a 30-day login streak', null, 'uncommon', 31),
  ('frame_gold',        'avatar_frame', 'Gold Orbit',        'A hundred days straight.',              '{"color":"gold","style":"orbit","animated":true}',  'streak', 'streak_100',        'Keep a 100-day login streak', null, 'epic', 32),
  ('frame_elite',       'avatar_frame', 'Elite Halo',        'The Elite ring.',                       '{"color":"violet","style":"double","animated":true}','rank',  'rank_elite',        'Reach Elite rank', null, 'legendary', 33),
  ('frame_ship',        'avatar_frame', 'Launch Ring',       'Shipped a project.',                    '{"color":"blue","style":"ticks"}',                  'badge',  'first_ship',        'Ship your first project', null, 'uncommon', 34),
  ('frame_arcade',      'avatar_frame', 'Arcade',            'A week of daily games.',                '{"color":"pink","style":"pixel"}',                  'badge',  'game_streak_7',     'Solve a daily game 7 days in a row', null, 'uncommon', 35),
  ('frame_mentor',      'avatar_frame', 'Mentor Ring',       'The mentor ring.',                      '{"color":"gold","style":"ticks"}',                  'role',   'mentor',            'Become a mentor', null, 'rare', 36),
  ('frame_gold_mentor', 'avatar_frame', 'Gold Mentor Orbit', 'Animated while you hold Gold Mentor.',  '{"color":"gold","style":"double","animated":true}', 'role',   'gold_mentor',       'Reach Gold Mentor (held)', 'gold_mentor', 'epic', 37),
  ('frame_amb_silver',  'avatar_frame', 'Silver Ambassador', 'Animated while you hold Silver+.',      '{"color":"silver","style":"orbit","animated":true}','role',   'ambassador_silver', 'Reach Silver Ambassador (held)', 'ambassador_silver', 'epic', 38),
  -- profile covers
  ('cover_plain',       'profile_cover', 'Plain',         'Clean and quiet.',                '{"color":"ink","pattern":"none"}',       'default', null,             'Everyone has this', null, 'common', 50),
  ('cover_grid',        'profile_cover', 'Blueprint',     'A grid for builders.',            '{"color":"violet","pattern":"grid"}',    'default', null,             'Everyone has this', null, 'common', 51),
  ('cover_helper',      'profile_cover', 'Lighthouse',    'For people who answer.',          '{"color":"teal","pattern":"dots"}',      'badge',   'helper_10',      'Get 10 answers marked Helpful', null, 'uncommon', 52),
  ('cover_waves',       'profile_cover', 'Ember Waves',   'A month-long streak.',            '{"color":"bronze","pattern":"waves"}',   'streak',  'streak_30',      'Keep a 30-day login streak', null, 'uncommon', 53),
  ('cover_circuit',     'profile_cover', 'Circuit',       'Shipped a project.',              '{"color":"navy","pattern":"circuit"}',   'badge',   'first_ship',     'Ship your first project', null, 'uncommon', 54),
  ('cover_hive',        'profile_cover', 'Hive',          'Started a squad.',                '{"color":"teal","pattern":"hex"}',       'badge',   'squad_founder',  'Start a squad', null, 'common', 55),
  ('cover_arcade',      'profile_cover', 'Arcade',        'A month of daily games.',         '{"color":"pink","pattern":"pixels"}',    'badge',   'game_streak_30', 'Solve a daily game 30 days in a row', null, 'epic', 56),
  ('cover_gold',        'profile_cover', 'Gold Rush',     'Reached Gold.',                   '{"color":"gold","pattern":"chevrons"}',  'rank',    'rank_gold',      'Reach Gold rank (1,000 Rep)', null, 'rare', 57),
  ('cover_elite',       'profile_cover', 'Constellation', 'Reached Elite.',                  '{"color":"violet","pattern":"stars"}',   'rank',    'rank_elite',     'Reach Elite rank', null, 'legendary', 58),
  ('cover_master',      'profile_cover', 'Master Mentor', 'The Master Mentor cover.',        '{"color":"navy","pattern":"stars"}',     'role',    'master_mentor',  'Reach Master Mentor', null, 'legendary', 59),
  ('cover_amb_gold',    'profile_cover', 'Gold Campus',   'Gold ambassador cover.',          '{"color":"gold","pattern":"grid"}',      'role',    'ambassador_gold','Reach Gold Ambassador', null, 'legendary', 60),
  ('cover_season',      'profile_cover', 'Champion',      'Top 10 of a season.',             '{"color":"violet","pattern":"chevrons"}','season',  'season_top10',   'Finish a season in the top 10', null, 'legendary', 61),
  -- name colours (one subtle colour per role)
  ('colour_submentor',  'name_colour', 'Sub-mentor Blue', 'Your name in blue in chats.',  '{"color":"blue"}',   'role',   'submentor',         'Become a sub-mentor', null, 'uncommon', 70),
  ('colour_mentor',     'name_colour', 'Mentor Gold',     'Your name in gold in chats.',  '{"color":"gold"}',   'role',   'mentor',            'Become a mentor', null, 'rare', 71),
  ('colour_ambassador', 'name_colour', 'Ambassador Pink', 'Your name in pink in chats.',  '{"color":"pink"}',   'role',   'ambassador_bronze', 'Reach Bronze Ambassador', null, 'rare', 72),
  ('colour_elite',      'name_colour', 'Elite Violet',    'Your name in violet in chats.','{"color":"violet"}', 'rank',   'rank_elite',        'Reach Elite rank', null, 'legendary', 73),
  ('colour_ember',      'name_colour', 'Ember',           'For the 100-day grinders.',    '{"color":"bronze"}', 'streak', 'streak_100',        'Keep a 100-day login streak', null, 'epic', 74),
  ('colour_helper',     'name_colour', 'Helper Teal',     'A hundred Helpful answers.',   '{"color":"teal"}',   'badge',  'helper_100',        'Get 100 answers marked Helpful', null, 'epic', 75),
  -- titles (text under your name)
  ('title_grinder',       'title', '100-Day Grinder',   '', '{}', 'streak', 'streak_100',        'Keep a 100-day login streak', null, 'epic', 80),
  ('title_helper',        'title', 'Community Helper',  '', '{}', 'badge',  'helper_50',         'Get 50 answers marked Helpful', null, 'rare', 81),
  ('title_shipper',       'title', 'Shipped It',        '', '{}', 'badge',  'first_ship',        'Ship your first project', null, 'uncommon', 82),
  ('title_founder',       'title', 'Squad Founder',     '', '{}', 'badge',  'squad_founder',     'Start a squad', null, 'common', 83),
  ('title_puzzler',       'title', 'Daily Puzzler',     '', '{}', 'badge',  'game_streak_30',    'Solve a daily game 30 days in a row', null, 'epic', 84),
  ('title_submentor',     'title', 'Sub-mentor',        '', '{}', 'role',   'submentor',         'Become a sub-mentor', null, 'uncommon', 85),
  ('title_mentor',        'title', 'Mentor',            '', '{}', 'role',   'mentor',            'Become a mentor', null, 'rare', 86),
  ('title_gold_mentor',   'title', 'Gold Mentor',       '', '{}', 'role',   'gold_mentor',       'Reach Gold Mentor', null, 'epic', 87),
  ('title_master_mentor', 'title', 'Master Mentor',     '', '{}', 'role',   'master_mentor',     'Reach Master Mentor', null, 'legendary', 88),
  ('title_ambassador',    'title', 'Campus Ambassador', '', '{}', 'role',   'ambassador',        'Get approved as a campus ambassador', null, 'uncommon', 89),
  ('title_amb_bronze',    'title', 'Bronze Ambassador', '', '{}', 'role',   'ambassador_bronze', 'Reach Bronze Ambassador', null, 'rare', 90),
  ('title_amb_silver',    'title', 'Silver Ambassador', '', '{}', 'role',   'ambassador_silver', 'Reach Silver Ambassador', null, 'epic', 91),
  ('title_amb_gold',      'title', 'Gold Ambassador',   '', '{}', 'role',   'ambassador_gold',   'Reach Gold Ambassador', null, 'legendary', 92),
  ('title_elite',         'title', 'Elite Builder',     '', '{}', 'rank',   'rank_elite',        'Reach Elite rank', null, 'legendary', 93),
  ('title_made_it',       'title', 'Made It',           '', '{}', 'badge',  'got_hired',         'Share a Got hired win', null, 'rare', 94),
  ('title_champion',      'title', 'Season Champion',   '', '{}', 'season', 'season_top10',      'Finish a season in the top 10', null, 'legendary', 95),
  ('title_team',          'title', 'Shipyard Team',     '', '{}', 'admin',  null,                'Given by the Shipyard team', null, 'legendary', 96)
on conflict (id) do update set type = excluded.type, name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  hold_rule = excluded.hold_rule, rarity = excluded.rarity, sort = excluded.sort;

-- ================================================================ ambassadors, invite codes, referrals, events, Pro
create table if not exists public.ambassador_applications (
  id          text primary key default gen_random_uuid()::text,
  user_id     text not null references public.profiles(id) on delete cascade,
  college     text not null,
  why         text not null,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  note        text,
  reviewed_by text,
  created_at  timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists amb_apps_user_idx on public.ambassador_applications(user_id, created_at desc);
create table if not exists public.ambassadors (
  user_id          text primary key references public.profiles(id) on delete cascade,
  college          text not null,
  tier             text not null default 'ambassador' check (tier in ('ambassador', 'bronze', 'silver', 'gold')),
  last_season_tier text not null default 'ambassador' check (last_season_tier in ('ambassador', 'bronze', 'silver', 'gold')),
  active           boolean not null default true,
  approved_by      text,
  approved_at      timestamptz not null default now()
);
create table if not exists public.invite_codes (
  code       text primary key,
  owner_id   text not null references public.profiles(id) on delete cascade,
  season_id  text not null,
  used_by    text references public.profiles(id) on delete set null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists invite_codes_owner_idx on public.invite_codes(owner_id, season_id);
create table if not exists public.referrals (
  referred_id text primary key references public.profiles(id) on delete cascade,
  referrer_id text not null references public.profiles(id) on delete cascade,
  code        text,
  created_at  timestamptz not null default now(),
  active_at   timestamptz
);
create index if not exists referrals_referrer_idx on public.referrals(referrer_id);
create table if not exists public.ambassador_events (
  id            text primary key default gen_random_uuid()::text,
  ambassador_id text not null references public.profiles(id) on delete cascade,
  title         text not null,
  happened_on   date not null,
  attendees     int not null default 0 check (attendees between 0 and 5000),
  link          text,
  status        text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  verified_by   text,
  created_at    timestamptz not null default now(),
  verified_at   timestamptz
);
create index if not exists amb_events_owner_idx on public.ambassador_events(ambassador_id, happened_on);
create table if not exists public.pro_grants (
  id         text primary key default gen_random_uuid()::text,
  user_id    text not null references public.profiles(id) on delete cascade,
  until      timestamptz not null,
  reason     text not null,
  granted_by text,
  created_at timestamptz not null default now()
);

-- ================================================================ RLS: read what is public, write nothing directly
alter table public.seasons                 enable row level security;
alter table public.season_results          enable row level security;
alter table public.badges_catalog          enable row level security;
alter table public.user_badges             enable row level security;
alter table public.cosmetics               enable row level security;
alter table public.user_cosmetics          enable row level security;
alter table public.ambassador_applications enable row level security;
alter table public.ambassadors             enable row level security;
alter table public.invite_codes            enable row level security;
alter table public.referrals               enable row level security;
alter table public.ambassador_events       enable row level security;
alter table public.pro_grants              enable row level security;

drop policy if exists seasons_read on public.seasons;
create policy seasons_read on public.seasons for select to authenticated using (true);
drop policy if exists season_results_read on public.season_results;
create policy season_results_read on public.season_results for select to authenticated using (true);
drop policy if exists badges_catalog_read on public.badges_catalog;
create policy badges_catalog_read on public.badges_catalog for select to authenticated using (true);
drop policy if exists user_badges_read on public.user_badges;
create policy user_badges_read on public.user_badges for select to authenticated using (true);
drop policy if exists cosmetics_read on public.cosmetics;
create policy cosmetics_read on public.cosmetics for select to authenticated using (true);
drop policy if exists user_cosmetics_read on public.user_cosmetics;
create policy user_cosmetics_read on public.user_cosmetics for select to authenticated using (true);
drop policy if exists amb_apps_read on public.ambassador_applications;
create policy amb_apps_read on public.ambassador_applications for select to authenticated using (user_id = auth.uid()::text or public.is_admin());
drop policy if exists ambassadors_read on public.ambassadors;
create policy ambassadors_read on public.ambassadors for select to authenticated using (true);
drop policy if exists invite_codes_read on public.invite_codes;
create policy invite_codes_read on public.invite_codes for select to authenticated using (owner_id = auth.uid()::text or public.is_admin());
drop policy if exists referrals_read on public.referrals;
create policy referrals_read on public.referrals for select to authenticated
  using (referrer_id = auth.uid()::text or referred_id = auth.uid()::text or public.is_admin());
drop policy if exists amb_events_read on public.ambassador_events;
create policy amb_events_read on public.ambassador_events for select to authenticated
  using (status = 'verified' or ambassador_id = auth.uid()::text or public.is_admin());
drop policy if exists pro_grants_read on public.pro_grants;
create policy pro_grants_read on public.pro_grants for select to authenticated using (user_id = auth.uid()::text or public.is_admin());

-- ================================================================ metrics (real rows only)
/** Answers (chat messages) and posts by this person that someone else marked Helpful. */
create or replace function public._helpful_count(p_uid text, p_since timestamptz default null) returns int
language sql stable security definer set search_path = public as $$
  select (
    (select count(*) from messages m
      where m.sender_id = p_uid and (p_since is null or m.created_at >= p_since)
        and jsonb_typeof(m.reactions -> 'helpful') = 'array'
        and exists (select 1 from jsonb_array_elements_text(m.reactions -> 'helpful') v where v <> p_uid))
    + (select count(*) from posts po
      where po.author_id = p_uid and (p_since is null or po.created_at >= p_since)
        and jsonb_typeof(po.reactions -> 'helpful') = 'array'
        and exists (select 1 from jsonb_array_elements_text(po.reactions -> 'helpful') v where v <> p_uid))
  )::int
$$;

/** Learners in the mentor's Learning Pods whose Skill Check level went up after they joined. */
create or replace function public._learners_levelled(p_uid text) returns int
language sql stable security definer set search_path = public as $$
  select count(distinct l.user_id)::int
  from learning_members mm
  join learning_members l on l.pod_id = mm.pod_id and l.role = 'learner' and l.user_id <> p_uid
  where mm.user_id = p_uid and mm.role = 'mentor'
    and exists (
      select 1 from skill_attempts a2
      where a2.user_id = l.user_id and a2.finished_at > l.joined_at
        and skill_rank(a2.level) > (
          select coalesce(max(skill_rank(a1.level)), 99) from skill_attempts a1
          where a1.user_id = l.user_id and a1.finished_at is not null and a1.finished_at <= l.joined_at))
$$;

create or replace function public.mentor_tier_for(p_status text, p_is_submentor boolean, p_months numeric, p_levelled int) returns text
language sql immutable set search_path = public as $$
  select case
    when p_status = 'mentor' and coalesce(p_months, 0) >= 6 and p_levelled >= 50 then 'master'
    when p_status = 'mentor' and coalesce(p_months, 0) >= 3 and p_levelled >= 10 then 'gold'
    when p_status = 'mentor' then 'mentor'
    when p_status = 'submentor' or p_is_submentor then 'submentor'
    else null end
$$;
create or replace function public._mentor_rank(t text) returns int
language sql immutable set search_path = public as $$
  select case t when 'submentor' then 1 when 'mentor' then 2 when 'gold' then 3 when 'master' then 4 else 0 end
$$;

/** Campus ambassador benchmarks (per season), PRD module 11. */
create or replace function public.ambassador_tier_for(p_active_refs int, p_events int, p_college_pos int) returns text
language sql immutable set search_path = public as $$
  select case
    when p_active_refs >= 200 and p_events >= 10 and p_college_pos between 1 and 5 then 'gold'
    when p_active_refs >= 75 and p_events >= 5 and p_college_pos between 1 and 20 then 'silver'
    when p_active_refs >= 25 and p_events >= 2 then 'bronze'
    else 'ambassador' end
$$;
create or replace function public._amb_rank(t text) returns int
language sql immutable set search_path = public as $$
  select case t when 'ambassador' then 1 when 'bronze' then 2 when 'silver' then 3 when 'gold' then 4 else 0 end
$$;

/** Position of a college on the college leaderboard (sum of member lifetime Rep). null if unranked. */
create or replace function public._college_position(p_college text) returns int
language sql stable security definer set search_path = public as $$
  select pos::int from (
    select lower(trim(college)) k, rank() over (order by sum(rep) desc) pos
    from profiles where trim(college) <> '' and not is_seed and not banned group by lower(trim(college)) having sum(rep) > 0
  ) x where x.k = lower(trim(p_college))
$$;

create or replace function public._reward_metrics(p_uid text, p_full boolean default false) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p profiles; shipped int; mrank int; m_since timestamptz; levelled int := null; amb ambassadors; top10 int := null;
begin
  select * into p from profiles where id = p_uid;
  if p.id is null then return null; end if;
  select count(*) into shipped from project_contributors where user_id = p_uid;
  select * into amb from ambassadors where user_id = p_uid and active;
  mrank := greatest(_mentor_rank(p.mentor_tier),
    case when p.mentor_status = 'mentor' then 2
         when p.mentor_status = 'submentor' or exists (select 1 from learning_members where user_id = p_uid and role = 'submentor') then 1 else 0 end);
  if p_full then
    levelled := _learners_levelled(p_uid);
    select min(joined_at) into m_since from learning_members where user_id = p_uid and role = 'mentor';
    mrank := greatest(mrank, _mentor_rank(mentor_tier_for(p.mentor_status,
      exists (select 1 from learning_members where user_id = p_uid and role = 'submentor'),
      extract(epoch from now() - m_since) / (30 * 86400), levelled)));
    select count(*) into top10 from game_leaderboard('week', 'everyone') g where g.user_id = p_uid and g.rank <= 10;
  end if;
  return jsonb_build_object(
    'posts',             (select count(*) from posts where author_id = p_uid),
    'helpful',           _helpful_count(p_uid, null),
    'pool_days',         (select count(distinct (created_at at time zone 'Asia/Kolkata')::date) from messages
                           where sender_id = p_uid and conversation_id = 'pool' and type not in ('system', 'prompt', 'welcome')),
    'rep',               p.rep,
    'shipped',           shipped,
    'rank',              rank_for(p.rep, shipped),
    'rank_level',        rank_level(rank_for(p.rep, shipped)),
    'projects',          shipped,
    'squads_owned',      (select count(*) from squads where owner_id = p_uid),
    'endorsements',      (select count(*) from endorsements where to_user_id = p_uid),
    'skill_rank',        skill_rank(p.skill_level),
    'best_login_streak', greatest(p.best_login_streak, p.login_streak),
    'login_streak',      p.login_streak,
    'game_points',       p.game_points,
    'game_streak',       p.game_streak,
    'games_top10',       top10,
    'classes_taught',    (select count(*) from classes where host_id = p_uid and starts_at < now()),
    'mentor_rank',       mrank,
    'learners_levelled', levelled,
    'ambassador_rank',   case when amb.user_id is null then 0 else _amb_rank(amb.tier) end,
    'wins_interview',    (select count(*) from wins where user_id = p_uid and type = 'interview'),
    'wins_gig',          (select count(*) from wins where user_id = p_uid and type = 'gig'),
    'wins_job',          (select count(*) from wins where user_id = p_uid and type = 'job')
  );
end $$;

-- ================================================================ awarding
create or replace function public._award_badge(p_uid text, p_badge text, p_source text default 'auto', p_notify boolean default true) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int; b badges_catalog;
begin
  insert into user_badges (user_id, badge_id, source) values (p_uid, p_badge, p_source) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return false; end if;
  select * into b from badges_catalog where id = p_badge;
  if p_notify and b.notify and not coalesce((select is_seed from profiles where id = p_uid), false) then
    insert into notifications (user_id, icon, text, href)
    values (p_uid, 'award', 'Badge unlocked: ' || b.name || '. ' || b.description, '/badges');
  end if;
  return true;
end $$;

/** Whether a top-tier reward's condition is still held (animated frames need the tier to be held). */
create or replace function public._holds(p_uid text, p_rule text) returns boolean
language sql stable security definer set search_path = public as $$
  select case p_rule
    when 'ambassador_silver' then exists (select 1 from ambassadors where user_id = p_uid and active and tier in ('silver', 'gold'))
    when 'gold_mentor' then exists (select 1 from profiles where id = p_uid and mentor_status = 'mentor' and mentor_tier in ('gold', 'master'))
    else true end
$$;

/** Keeps profiles.badges (legacy text[]) equal to the earned catalog names, oldest first. */
create or replace function public._sync_badge_names(p_uid text) returns void
language plpgsql security definer set search_path = public as $$
declare v text[];
begin
  select coalesce(array_agg(b.name order by ub.awarded_at, b.sort), '{}') into v
  from user_badges ub join badges_catalog b on b.id = ub.badge_id where ub.user_id = p_uid;
  update profiles set badges = v where id = p_uid and badges is distinct from v;
end $$;

/** Free Pro while an active mentor or a Bronze+ ambassador; kept 30 days ahead and refreshed nightly. */
create or replace function public._refresh_pro(p_uid text) returns void
language plpgsql security definer set search_path = public as $$
declare p profiles; why text;
begin
  select * into p from profiles where id = p_uid;
  if p.mentor_status = 'mentor' then why := 'Active mentor';
  elsif exists (select 1 from ambassadors where user_id = p_uid and active and tier in ('bronze', 'silver', 'gold')) then why := 'Bronze+ ambassador';
  end if;
  if why is not null and (p.pro_until is null or p.pro_until < now() + interval '7 days') then
    update profiles set pro_until = now() + interval '30 days' where id = p_uid;
    insert into pro_grants (user_id, until, reason, granted_by) values (p_uid, now() + interval '30 days', why, 'auto');
  end if;
end $$;

/**
 * Checks real data and awards every badge whose benchmark is met, unlocks the cosmetics those badges give,
 * keeps profiles.badges in sync and refreshes Pro. Returns {badges: [...new ids], cosmetics: [...new ids]}.
 * p_full also computes the heavier metrics (weekly game top 10, learners levelled up, mentor tier).
 */
create or replace function public.evaluate_badges(p_uid text, p_full boolean default false, p_notify boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m jsonb; b record; got text[] := '{}'; cos text[] := '{}'; cname text; tier text; m_since timestamptz;
begin
  m := _reward_metrics(p_uid, p_full);
  if m is null then return null; end if;
  if p_full then
    select min(joined_at) into m_since from learning_members where user_id = p_uid and role = 'mentor';
    select mentor_tier_for(p.mentor_status, exists (select 1 from learning_members where user_id = p_uid and role = 'submentor'),
             extract(epoch from now() - m_since) / (30 * 86400), coalesce((m ->> 'learners_levelled')::int, 0))
      into tier from profiles p where p.id = p_uid;
    update profiles set mentor_tier = tier where id = p_uid and mentor_tier is distinct from tier;
  end if;
  for b in select * from badges_catalog c where c.metric is not null
             and not exists (select 1 from user_badges ub where ub.user_id = p_uid and ub.badge_id = c.id) order by c.sort loop
    if coalesce((m ->> b.metric)::numeric, 0) >= b.target then
      if _award_badge(p_uid, b.id, 'auto', p_notify) then got := got || b.id; end if;
    end if;
  end loop;
  with ins as (
    insert into user_cosmetics (user_id, cosmetic_id, source)
    select p_uid, c.id, c.unlock_kind from cosmetics c
    join user_badges ub on ub.badge_id = c.unlock_badge and ub.user_id = p_uid
    on conflict do nothing returning cosmetic_id
  ) select coalesce(array_agg(cosmetic_id), '{}') into cos from ins;
  if cardinality(cos) > 0 and p_notify and not coalesce((select is_seed from profiles where id = p_uid), false) then
    select string_agg(name, ', ' order by sort) into cname from cosmetics where id = any(cos);
    insert into notifications (user_id, icon, text, href)
    values (p_uid, 'sparkles', 'New look unlocked: ' || cname || '. Equip it in Customize.', '/customize');
  end if;
  -- Unequip held rewards that are no longer held.
  update profiles pr set equipped_frame = null where pr.id = p_uid and pr.equipped_frame is not null
    and not _holds(p_uid, (select hold_rule from cosmetics where id = pr.equipped_frame));
  perform _sync_badge_names(p_uid);
  perform _refresh_pro(p_uid);
  return jsonb_build_object('badges', to_jsonb(got), 'cosmetics', to_jsonb(cos));
end $$;

/** The signed-in member asks for a re-check (Badges screen). At most every 20 seconds. */
create or replace function public.evaluate_my_rewards() returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; last timestamptz;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  select rewards_checked_at into last from profiles where id = uid;
  if last is not null and last > now() - interval '20 seconds' then
    return jsonb_build_object('badges', '[]'::jsonb, 'cosmetics', '[]'::jsonb, 'throttled', true);
  end if;
  update profiles set rewards_checked_at = now() where id = uid;
  perform _refresh_ambassador(uid, false);
  return evaluate_badges(uid, true, true);
end $$;

-- Triggers: awarding never breaks the action that caused it.
create or replace function public._rewards_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_uid text;
begin
  v_uid := to_jsonb(new) ->> tg_argv[0];
  if v_uid is null or pg_trigger_depth() > 2 or not exists (select 1 from profiles where id = v_uid) then return null; end if;
  begin
    perform evaluate_badges(v_uid, false, true);
  exception when others then
    raise warning 'rewards: %', sqlerrm;
  end;
  return null;
end $$;

drop trigger if exists rewards_posts_insert on public.posts;
create trigger rewards_posts_insert after insert on public.posts for each row execute function public._rewards_trigger('author_id');
drop trigger if exists rewards_posts_helpful on public.posts;
create trigger rewards_posts_helpful after update of reactions on public.posts for each row
  when (old.reactions -> 'helpful' is distinct from new.reactions -> 'helpful') execute function public._rewards_trigger('author_id');
drop trigger if exists rewards_messages_helpful on public.messages;
create trigger rewards_messages_helpful after update of reactions on public.messages for each row
  when (old.reactions -> 'helpful' is distinct from new.reactions -> 'helpful') execute function public._rewards_trigger('sender_id');
drop trigger if exists rewards_contributors on public.project_contributors;
create trigger rewards_contributors after insert on public.project_contributors for each row execute function public._rewards_trigger('user_id');
drop trigger if exists rewards_squads on public.squads;
create trigger rewards_squads after insert on public.squads for each row execute function public._rewards_trigger('owner_id');
drop trigger if exists rewards_wins on public.wins;
create trigger rewards_wins after insert on public.wins for each row execute function public._rewards_trigger('user_id');
drop trigger if exists rewards_endorsements on public.endorsements;
create trigger rewards_endorsements after insert on public.endorsements for each row execute function public._rewards_trigger('to_user_id');
drop trigger if exists rewards_learning on public.learning_members;
create trigger rewards_learning after insert or update of role on public.learning_members for each row execute function public._rewards_trigger('user_id');
drop trigger if exists rewards_profile on public.profiles;
create trigger rewards_profile after update of login_streak, best_login_streak, skill_level, mentor_status, game_streak, game_points, rep on public.profiles
  for each row when (old.login_streak is distinct from new.login_streak or old.best_login_streak is distinct from new.best_login_streak
    or old.skill_level is distinct from new.skill_level or old.mentor_status is distinct from new.mentor_status
    or old.game_streak is distinct from new.game_streak or old.game_points is distinct from new.game_points or old.rep is distinct from new.rep)
  execute function public._rewards_trigger('id');

-- ================================================================ equip (ownership checked on the server)
create or replace function public.equip_cosmetic(p_type text, p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; cz cosmetics;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if p_type not in ('name_banner', 'avatar_frame', 'profile_cover', 'name_colour', 'title') then raise exception 'Unknown cosmetic type.'; end if;
  if p_id is not null then
    select * into cz from cosmetics where id = p_id;
    if cz.id is null or cz.type <> p_type then raise exception 'That item doesn''t fit here.' using errcode = 'P0001'; end if;
    if cz.unlock_kind <> 'default' and not exists (select 1 from user_cosmetics where user_id = uid and cosmetic_id = p_id) then
      raise exception 'You haven''t unlocked %. %.', cz.name, cz.unlock_text using errcode = 'P0001';
    end if;
    if not _holds(uid, cz.hold_rule) then
      raise exception '% is only shown while you hold the tier.', cz.name using errcode = 'P0001';
    end if;
  end if;
  case p_type
    when 'name_banner' then update profiles set equipped_banner = p_id where id = uid;
    when 'avatar_frame' then update profiles set equipped_frame = p_id where id = uid;
    when 'profile_cover' then update profiles set equipped_cover = p_id where id = uid;
    when 'name_colour' then update profiles set equipped_colour = p_id where id = uid;
    when 'title' then update profiles set equipped_title = p_id, title = coalesce(cz.name, '') where id = uid;
  end case;
end $$;

-- ================================================================ admin grants (no payments: Pro is granted, never sold)
create or replace function public.admin_grant_cosmetic(p_user text, p_cosmetic text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if not exists (select 1 from cosmetics where id = p_cosmetic) then raise exception 'Unknown cosmetic.'; end if;
  insert into user_cosmetics (user_id, cosmetic_id, source) values (p_user, p_cosmetic, 'admin') on conflict do nothing;
  insert into notifications (user_id, icon, text, href)
  values (p_user, 'sparkles', 'The Shipyard team gave you: ' || (select name from cosmetics where id = p_cosmetic) || '. Equip it in Customize.', '/customize');
end $$;

create or replace function public.admin_grant_badge(p_user text, p_badge text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if not exists (select 1 from badges_catalog where id = p_badge) then raise exception 'Unknown badge.'; end if;
  perform _award_badge(p_user, p_badge, 'admin', true);
  perform evaluate_badges(p_user, false, true);
end $$;

create or replace function public.admin_grant_pro(p_user text, p_days int, p_reason text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v timestamptz;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  if p_days not between 1 and 365 then raise exception 'Pick 1 to 365 days.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Add a reason.' using errcode = 'P0001'; end if;
  update profiles set pro_until = greatest(coalesce(pro_until, now()), now()) + make_interval(days => p_days) where id = p_user returning pro_until into v;
  if v is null then raise exception 'Member not found.'; end if;
  insert into pro_grants (user_id, until, reason, granted_by) values (p_user, v, trim(p_reason), auth.uid()::text);
  insert into notifications (user_id, icon, text, href) values (p_user, 'sparkles', 'You have Shipyard Pro until ' || to_char(v at time zone 'Asia/Kolkata', 'DD Mon YYYY') || '.', '/customize');
  return v;
end $$;

-- ================================================================ ambassadors
create or replace function public._ensure_codes(p_uid text) returns void
language plpgsql security definer set search_path = public as $$
declare sid text := _ensure_season(); have int; i int;
begin
  select count(*) into have from invite_codes where owner_id = p_uid and season_id = sid;
  for i in 1 .. greatest(0, 50 - have) loop
    insert into invite_codes (code, owner_id, season_id)
    values ('SY-' || upper(substr(md5(random()::text || clock_timestamp()::text || p_uid), 1, 6)), p_uid, sid)
    on conflict do nothing;
  end loop;
end $$;

/** This season's numbers for one ambassador. */
create or replace function public._ambassador_stats(p_uid text) returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (select _ist_start(_season_start()) t, _season_start() d)
  select jsonb_build_object(
    'signups', (select count(*) from referrals r, s where r.referrer_id = p_uid and r.created_at >= s.t),
    'active', (select count(*) from referrals r, s where r.referrer_id = p_uid and r.active_at >= s.t),
    'active_total', (select count(*) from referrals r where r.referrer_id = p_uid and r.active_at is not null),
    'events', (select count(*) from ambassador_events e, s where e.ambassador_id = p_uid and e.status = 'verified' and e.happened_on >= s.d),
    'events_pending', (select count(*) from ambassador_events e where e.ambassador_id = p_uid and e.status = 'pending'),
    'college_position', (select _college_position(a.college) from ambassadors a where a.user_id = p_uid))
$$;

/** Recomputes the tier from this season's benchmarks (best of this and last season), unlocks rewards on a rise. */
create or replace function public._refresh_ambassador(p_uid text, p_notify boolean default true) returns text
language plpgsql security definer set search_path = public as $$
declare a ambassadors; st jsonb; t text; eff text;
begin
  select * into a from ambassadors where user_id = p_uid;
  if a.user_id is null then return null; end if;
  if not a.active then
    update profiles set ambassador_tier = null where id = p_uid and ambassador_tier is not null;
    return null;
  end if;
  st := _ambassador_stats(p_uid);
  t := ambassador_tier_for((st ->> 'active')::int, (st ->> 'events')::int, coalesce((st ->> 'college_position')::int, 0));
  eff := case when _amb_rank(t) >= _amb_rank(a.last_season_tier) then t else a.last_season_tier end;
  if eff is distinct from a.tier then
    update ambassadors set tier = eff where user_id = p_uid;
    if _amb_rank(eff) > _amb_rank(a.tier) and p_notify then
      insert into notifications (user_id, icon, text, href)
      values (p_uid, 'award', 'You reached ' || initcap(eff) || ' Ambassador. New rewards are unlocked.', '/ambassadors');
    end if;
  end if;
  update profiles set ambassador_tier = eff where id = p_uid and ambassador_tier is distinct from eff;
  perform evaluate_badges(p_uid, false, p_notify);
  return eff;
end $$;

create or replace function public.apply_ambassador(p_college text, p_why text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; v_id text; last ambassador_applications; who text;
begin
  if uid is null then raise exception 'Sign in first.'; end if;
  if exists (select 1 from ambassadors where user_id = uid and active) then raise exception 'You''re already an ambassador.' using errcode = 'P0001'; end if;
  select * into last from ambassador_applications where user_id = uid order by created_at desc limit 1;
  if last.status = 'pending' then raise exception 'Your application is being reviewed.' using errcode = 'P0001'; end if;
  if last.status = 'rejected' and last.reviewed_at > now() - interval '30 days' then
    raise exception 'You can apply again on %.', to_char(last.reviewed_at + interval '30 days', 'DD Mon') using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_college, ''))) not between 2 and 80 then raise exception 'Enter your college name.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_why, ''))) not between 30 and 800 then
    raise exception 'Tell us why in 30 to 800 characters.' using errcode = 'P0001';
  end if;
  perform check_content(p_college);
  perform check_content(p_why);
  insert into ambassador_applications (user_id, college, why) values (uid, trim(p_college), trim(p_why)) returning id into v_id;
  select username into who from profiles where id = uid;
  insert into notifications (user_id, icon, text, href)
    select id, 'flag', 'New ambassador application from @' || who || ' (' || trim(p_college) || ').', '/ambassadors' from profiles where is_admin;
  return v_id;
end $$;

create or replace function public.review_ambassador(p_app text, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare app ambassador_applications; n int;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  select * into app from ambassador_applications where id = p_app for update;
  if app.id is null or app.status <> 'pending' then raise exception 'This application was already reviewed.' using errcode = 'P0001'; end if;
  if p_approve then
    select count(*) into n from ambassadors where active and lower(trim(college)) = lower(trim(app.college)) and user_id <> app.user_id;
    if n >= 3 then raise exception '% already has 3 ambassadors.', app.college using errcode = 'P0001'; end if;
    insert into ambassadors (user_id, college, approved_by) values (app.user_id, app.college, auth.uid()::text)
      on conflict (user_id) do update set college = excluded.college, active = true, approved_by = excluded.approved_by, approved_at = now();
    perform _ensure_codes(app.user_id);
    insert into notifications (user_id, icon, text, href)
      values (app.user_id, 'flag', 'You''re now the Shipyard campus ambassador for ' || app.college || '. Your 50 invite codes are ready.', '/ambassadors');
    perform _refresh_ambassador(app.user_id, true);
  else
    insert into notifications (user_id, icon, text, href)
      values (app.user_id, 'flag', 'Your ambassador application wasn''t approved this time.' || coalesce(' ' || nullif(trim(p_note), ''), ''), '/ambassadors');
  end if;
  update ambassador_applications set status = case when p_approve then 'approved' else 'rejected' end, note = nullif(trim(coalesce(p_note, '')), ''),
    reviewed_by = auth.uid()::text, reviewed_at = now() where id = p_app;
end $$;

create or replace function public.set_ambassador_active(p_user text, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  update ambassadors set active = p_active where user_id = p_user;
  perform _refresh_ambassador(p_user, false);
end $$;

/** A new member (first 14 days) enters an ambassador's invite code. */
create or replace function public.redeem_invite_code(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; ic invite_codes; me profiles; owner_name text;
begin
  select * into me from profiles where id = uid;
  if me.id is null then raise exception 'Sign in first.'; end if;
  if me.created_at < now() - interval '14 days' then raise exception 'Invite codes are for new members (first 14 days).' using errcode = 'P0001'; end if;
  if exists (select 1 from referrals where referred_id = uid) then raise exception 'You''ve already used an invite code.' using errcode = 'P0001'; end if;
  select * into ic from invite_codes where code = upper(trim(p_code)) for update;
  if ic.code is null then raise exception 'That code doesn''t exist.' using errcode = 'P0001'; end if;
  if ic.used_by is not null then raise exception 'That code was already used.' using errcode = 'P0001'; end if;
  if ic.owner_id = uid then raise exception 'You can''t use your own code.' using errcode = 'P0001'; end if;
  if not exists (select 1 from ambassadors where user_id = ic.owner_id and active) then raise exception 'That code is no longer active.' using errcode = 'P0001'; end if;
  update invite_codes set used_by = uid, used_at = now() where code = ic.code;
  insert into referrals (referred_id, referrer_id, code) values (uid, ic.owner_id, ic.code);
  select name into owner_name from profiles where id = ic.owner_id;
  insert into notifications (user_id, icon, text, href)
    values (ic.owner_id, 'user-plus', me.name || ' (@' || me.username || ') joined with your invite code. They count once they''re still active after 14 days.', '/ambassadors');
  return owner_name;
end $$;

create or replace function public.log_ambassador_event(p_title text, p_on date, p_attendees int, p_link text default null) returns text
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; v_id text; n int; who text;
begin
  if not exists (select 1 from ambassadors where user_id = uid and active) then raise exception 'Only active ambassadors can log events.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_title, ''))) not between 4 and 120 then raise exception 'Give the event a clear title.' using errcode = 'P0001'; end if;
  if p_on is null or p_on > today_ist() or p_on < _season_start() then
    raise exception 'Log events that already happened this season.' using errcode = 'P0001';
  end if;
  if coalesce(p_attendees, -1) not between 0 and 5000 then raise exception 'Attendees must be 0 to 5000.' using errcode = 'P0001'; end if;
  if p_link is not null and trim(p_link) <> '' and trim(p_link) !~* '^https?://' then raise exception 'Links start with https://' using errcode = 'P0001'; end if;
  select count(*) into n from ambassador_events where ambassador_id = uid and created_at > now() - interval '1 day';
  if n >= 3 then raise exception 'You can log 3 events a day.' using errcode = 'P0001'; end if;
  perform check_content(p_title);
  perform check_content(p_link);
  insert into ambassador_events (ambassador_id, title, happened_on, attendees, link)
    values (uid, trim(p_title), p_on, p_attendees, nullif(trim(coalesce(p_link, '')), '')) returning id into v_id;
  select username into who from profiles where id = uid;
  insert into notifications (user_id, icon, text, href)
    select id, 'calendar-check', '@' || who || ' logged an event to verify: ' || trim(p_title), '/ambassadors' from profiles where is_admin;
  return v_id;
end $$;

create or replace function public.verify_ambassador_event(p_event text, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare e ambassador_events;
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  select * into e from ambassador_events where id = p_event for update;
  if e.id is null or e.status <> 'pending' then raise exception 'Already reviewed.' using errcode = 'P0001'; end if;
  update ambassador_events set status = case when p_approve then 'verified' else 'rejected' end, verified_by = auth.uid()::text, verified_at = now() where id = p_event;
  insert into notifications (user_id, icon, text, href)
    values (e.ambassador_id, 'calendar-check', 'Your event "' || e.title || '" was ' || case when p_approve then 'verified.' else 'not verified.' end, '/ambassadors');
  perform _refresh_ambassador(e.ambassador_id, true);
end $$;

/** Everything the ambassador screen needs for the signed-in member. */
create or replace function public.my_ambassador() returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid text := auth.uid()::text; a ambassadors; app ambassador_applications; me profiles; ref referrals; sid text := _ensure_season(); se seasons;
begin
  select * into me from profiles where id = uid;
  if me.id is null then raise exception 'Sign in first.'; end if;
  select * into a from ambassadors where user_id = uid;
  select * into app from ambassador_applications where user_id = uid order by created_at desc limit 1;
  select * into ref from referrals where referred_id = uid;
  select * into se from seasons where id = sid;
  if a.user_id is not null and a.active then perform _ensure_codes(uid); end if;
  return jsonb_build_object(
    'status', case when a.user_id is not null and a.active then 'active' when app.status = 'pending' then 'pending'
                   when app.status = 'rejected' then 'rejected' when a.user_id is not null then 'inactive' else 'none' end,
    'application', case when app.id is null then null else jsonb_build_object('college', app.college, 'why', app.why, 'status', app.status,
                     'note', app.note, 'created_at', app.created_at, 'reviewed_at', app.reviewed_at) end,
    'ambassador', case when a.user_id is null then null else jsonb_build_object('college', a.college, 'tier', a.tier, 'approved_at', a.approved_at,
                     'last_season_tier', a.last_season_tier, 'active', a.active) end,
    'season', jsonb_build_object('id', se.id, 'name', se.name, 'starts_on', se.starts_on, 'ends_on', se.ends_on),
    'stats', case when a.user_id is null then null else _ambassador_stats(uid) end,
    'codes', case when a.user_id is null or not a.active then '[]'::jsonb else coalesce((
               select jsonb_agg(jsonb_build_object('code', ic.code, 'used', ic.used_by is not null, 'used_at', ic.used_at) order by ic.used_at nulls first, ic.code)
               from invite_codes ic where ic.owner_id = uid and ic.season_id = sid), '[]') end,
    'referrals', coalesce((select jsonb_agg(jsonb_build_object('user_id', r.referred_id, 'name', p.name, 'username', p.username,
                   'joined', r.created_at, 'active', r.active_at is not null) order by r.created_at desc)
                 from referrals r join profiles p on p.id = r.referred_id where r.referrer_id = uid), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'happened_on', e.happened_on, 'attendees', e.attendees,
                 'link', e.link, 'status', e.status) order by e.happened_on desc) from ambassador_events e where e.ambassador_id = uid), '[]'),
    'can_redeem', ref.referred_id is null and me.created_at > now() - interval '14 days',
    'referred_by', case when ref.referred_id is null then null else (select jsonb_build_object('name', name, 'username', username) from profiles where id = ref.referrer_id) end
  );
end $$;

/** Admin review queue: pending applications, events to verify, and the active roster. */
create or replace function public.ambassador_admin() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'applications', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'user_id', x.user_id, 'name', p.name, 'username', p.username, 'rep', p.rep,
        'college', x.college, 'why', x.why, 'created_at', x.created_at,
        'college_count', (select count(*) from ambassadors a where a.active and lower(trim(a.college)) = lower(trim(x.college)))) order by x.created_at)
      from ambassador_applications x join profiles p on p.id = x.user_id where x.status = 'pending'), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'happened_on', e.happened_on, 'attendees', e.attendees,
        'link', e.link, 'user_id', e.ambassador_id, 'name', p.name, 'username', p.username, 'college', a.college) order by e.created_at)
      from ambassador_events e join profiles p on p.id = e.ambassador_id left join ambassadors a on a.user_id = e.ambassador_id where e.status = 'pending'), '[]'),
    'roster', coalesce((select jsonb_agg(jsonb_build_object('user_id', a.user_id, 'name', p.name, 'username', p.username, 'college', a.college,
        'tier', a.tier, 'active', a.active, 'stats', _ambassador_stats(a.user_id)) order by a.active desc, p.name)
      from ambassadors a join profiles p on p.id = a.user_id), '[]'));
end $$;

-- ================================================================ leaderboards (real rows only; made-up seed profiles never appear)
/**
 * p_board: rep | helpers | mentors | ambassadors. p_period: today | week | season | all. p_scope: everyone | pod | college | friends.
 * Returns the top p_limit plus the caller's own row when it falls outside.
 */
create or replace function public.leaderboard(p_board text, p_period text default 'week', p_scope text default 'everyone', p_limit int default 50)
returns table (user_id text, name text, username text, college text, score bigint, place bigint, detail text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_me text := auth.uid()::text; v_since timestamptz; my_college text; lim int := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  if p_board not in ('rep', 'helpers', 'mentors', 'ambassadors') then raise exception 'Unknown leaderboard.'; end if;
  v_since := case p_period when 'today' then _ist_start(today_ist()) when 'week' then now() - interval '7 days'
                           when 'season' then _ist_start(_season_start()) else null end;
  select p.college into my_college from profiles p where p.id = v_me;
  return query
  with scores as (
    select pr.id uid, pr.rep::bigint score, null::text detail from profiles pr
      where p_board = 'rep' and v_since is null
    union all
    select e.user_id, sum(e.points)::bigint, null from rep_events e
      where p_board = 'rep' and v_since is not null and e.created_at >= v_since group by e.user_id
    union all
    select h.uid, sum(h.n)::bigint, null from (
      select m.sender_id uid, count(*) n from messages m
        where p_board = 'helpers' and (v_since is null or m.created_at >= v_since) and jsonb_typeof(m.reactions -> 'helpful') = 'array'
          and exists (select 1 from jsonb_array_elements_text(m.reactions -> 'helpful') v where v <> m.sender_id) group by m.sender_id
      union all
      select po.author_id, count(*) from posts po
        where p_board = 'helpers' and not po.is_anonymous and (v_since is null or po.created_at >= v_since) and jsonb_typeof(po.reactions -> 'helpful') = 'array'
          and exists (select 1 from jsonb_array_elements_text(po.reactions -> 'helpful') v where v <> po.author_id) group by po.author_id
    ) h group by h.uid
    union all
    select x.uid, (x.classes * 10 + x.learners)::bigint, x.classes || ' classes Â· ' || x.learners || ' learners' from (
      select pr.id uid,
        (select count(*) from classes c where c.host_id = pr.id and c.starts_at < now() and (v_since is null or c.starts_at >= v_since)) classes,
        (select count(distinct l2.user_id) from learning_members l1 join learning_members l2 on l2.pod_id = l1.pod_id and l2.role = 'learner'
           where l1.user_id = pr.id and l1.role in ('mentor', 'submentor')) learners
      from profiles pr
      where p_board = 'mentors' and (pr.mentor_status in ('mentor', 'submentor')
        or exists (select 1 from learning_members lm where lm.user_id = pr.id and lm.role in ('mentor', 'submentor')))
    ) x
    union all
    select a.user_id,
      (select count(*) from referrals r where r.referrer_id = a.user_id and r.active_at is not null and (v_since is null or r.active_at >= v_since))::bigint,
      initcap(a.tier) || ' Â· ' || (select count(*) from ambassador_events e where e.ambassador_id = a.user_id and e.status = 'verified'
        and (v_since is null or e.happened_on >= (v_since at time zone 'Asia/Kolkata')::date)) || ' events Â· ' || a.college
    from ambassadors a where p_board = 'ambassadors' and a.active
  ), scoped as (
    select s.uid, pr.name, pr.username, pr.college, s.score, s.detail from scores s join profiles pr on pr.id = s.uid
    where not pr.is_seed and not pr.banned and (s.score > 0 or p_board = 'ambassadors')
      and case p_scope
        when 'pod' then s.uid = v_me or share_pod(v_me, s.uid)
        when 'college' then coalesce(my_college, '') <> '' and lower(trim(pr.college)) = lower(trim(my_college))
        when 'friends' then s.uid = v_me or are_friends(v_me, s.uid)
        else true end
  ), ranked as (
    select sc.*, rank() over (order by sc.score desc) pos, row_number() over (order by sc.score desc, sc.name) rn from scoped sc
  )
  select r.uid, r.name, r.username, r.college, r.score, r.pos, r.detail from ranked r
  where r.rn <= lim or r.uid = v_me order by r.rn;
end $$;

/** Colleges ranked by the Rep of their members (period: week | season | all). */
create or replace function public.college_leaderboard(p_period text default 'all')
returns table (college text, score bigint, members bigint, place bigint, mine boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare uid text := auth.uid()::text; v_since timestamptz; my_college text;
begin
  v_since := case p_period when 'week' then now() - interval '7 days' when 'season' then _ist_start(_season_start()) else null end;
  select lower(trim(p.college)) into my_college from profiles p where p.id = uid;
  return query
  with per as (
    select lower(trim(pr.college)) k, min(trim(pr.college)) label, count(*)::bigint members,
      sum(case when v_since is null then pr.rep else coalesce((select sum(e.points) from rep_events e where e.user_id = pr.id and e.created_at >= v_since), 0) end)::bigint score
    from profiles pr where trim(pr.college) <> '' and not pr.is_seed and not pr.banned group by lower(trim(pr.college))
  )
  select per.label, per.score, per.members, rank() over (order by per.score desc), per.k = my_college
  from per where per.score > 0 order by per.score desc limit 100;
end $$;

-- ================================================================ profile: rank path, streak, badges, real activity
/** Rank, path to the next rank, streak, season standing and equipped cosmetics for any member. */
create or replace function public.reward_profile(p_user text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p profiles; shipped int; rk text; nxt text; need_rep int; need_ship int; srep bigint; spos bigint; nextm int;
begin
  select * into p from profiles where id = p_user;
  if p.id is null then return null; end if;
  select count(*) into shipped from project_contributors where user_id = p_user;
  rk := rank_for(p.rep, shipped);
  nxt := case rk when 'Rookie' then 'Silver' when 'Silver' then 'Gold' when 'Gold' then 'Elite' else null end;
  need_rep := greatest(0, case nxt when 'Silver' then 250 when 'Gold' then 1000 when 'Elite' then 3000 else 0 end - p.rep);
  need_ship := case when nxt = 'Elite' and shipped < 1 then 1 else 0 end;
  select coalesce(sum(points), 0) into srep from rep_events where user_id = p_user and created_at >= _ist_start(_season_start());
  select count(*) + 1 into spos from (
    select e.user_id from rep_events e join profiles x on x.id = e.user_id
    where e.created_at >= _ist_start(_season_start()) and not x.is_seed group by e.user_id having sum(e.points) > srep) z;
  nextm := (select min(v) from unnest(array[7, 30, 100, 365]) v where v > p.login_streak);
  return jsonb_build_object(
    'rep', p.rep, 'shipped', shipped, 'rank', rk, 'next_rank', nxt, 'need_rep', need_rep, 'need_ship', need_ship,
    'skill_level', p.skill_level, 'helpful', _helpful_count(p_user, null),
    'login_streak', p.login_streak, 'best_login_streak', greatest(p.best_login_streak, p.login_streak), 'streak_freezes', p.streak_freezes,
    'last_active_date', p.last_active_date, 'next_milestone', nextm,
    'game_points', p.game_points, 'game_streak', p.game_streak,
    'season', jsonb_build_object('id', _season_id(), 'rep', srep, 'place', case when srep > 0 then spos else null end,
              'ends_on', (_season_start() + interval '3 months' - interval '1 day')::date),
    'mentor_tier', p.mentor_tier, 'mentor_status', p.mentor_status, 'ambassador_tier', p.ambassador_tier,
    'pro', p.pro_until is not null and p.pro_until > now(),
    'title', p.title,
    'equipped', jsonb_build_object('name_banner', p.equipped_banner, 'avatar_frame', p.equipped_frame, 'profile_cover', p.equipped_cover,
                'name_colour', p.equipped_colour, 'title', p.equipped_title),
    'badges', (select count(*) from user_badges where user_id = p_user),
    'badges_total', (select count(*) from badges_catalog));
end $$;

/** Every badge with this member's progress (current / target), when they earned it and how many members hold it. */
create or replace function public.badge_board(p_user text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m jsonb := _reward_metrics(p_user, true);
begin
  if m is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', b.id, 'name', b.name, 'description', b.description, 'category', b.category, 'tier', b.tier, 'how', b.how,
      'rarity', b.rarity, 'icon', b.icon, 'target', b.target,
      'current', case when b.metric is null then null else least(coalesce((m ->> b.metric)::numeric, 0), b.target) end,
      'earned_at', ub.awarded_at,
      'holders', (select count(*) from user_badges x join profiles px on px.id = x.user_id where x.badge_id = b.id and not px.is_seed))
    order by b.sort)
    from badges_catalog b left join user_badges ub on ub.badge_id = b.id and ub.user_id = p_user), '[]');
end $$;

/** The signed-in member's cosmetics: owned, equipped and how to unlock the rest. */
create or replace function public.my_cosmetics() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid text := auth.uid()::text; p profiles;
begin
  select * into p from profiles where id = uid;
  if p.id is null then raise exception 'Sign in first.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'type', c.type, 'name', c.name, 'description', c.description, 'art', c.art, 'unlock_kind', c.unlock_kind,
      'unlock_badge', c.unlock_badge, 'unlock_text', c.unlock_text, 'rarity', c.rarity, 'hold_rule', c.hold_rule,
      'owned', c.unlock_kind = 'default' or uc.cosmetic_id is not null,
      'held', _holds(uid, c.hold_rule),
      'equipped', coalesce(c.id in (p.equipped_banner, p.equipped_frame, p.equipped_cover, p.equipped_colour, p.equipped_title), false)) order by c.sort)
    from cosmetics c left join user_cosmetics uc on uc.cosmetic_id = c.id and uc.user_id = uid), '[]');
end $$;

/** Real activity per IST day: posts, comments, chat messages the viewer can see, and wins. */
create or replace function public.activity_days(p_user text, p_days int default 133) returns table (day date, n int)
language sql stable security definer set search_path = public as $$
  with lim as (select today_ist() - (least(greatest(coalesce(p_days, 133), 7), 371) - 1) d0),
  ok as (select not exists (select 1 from blocks b where (b.blocker_id = p_user and b.blocked_id = auth.uid()::text)
                                                      or (b.blocker_id = auth.uid()::text and b.blocked_id = p_user)) v),
  ev as (
    select (po.created_at at time zone 'Asia/Kolkata')::date d from posts po, lim
      where po.author_id = p_user and po.created_at >= _ist_start(lim.d0) and (not po.is_anonymous or p_user = auth.uid()::text)
    union all
    select (cm.created_at at time zone 'Asia/Kolkata')::date from comments cm, lim where cm.author_id = p_user and cm.created_at >= _ist_start(lim.d0)
    union all
    select (m.created_at at time zone 'Asia/Kolkata')::date from messages m, lim
      where m.sender_id = p_user and m.created_at >= _ist_start(lim.d0) and m.type not in ('system', 'prompt', 'welcome')
        and (is_member(m.conversation_id) or is_public_group(m.conversation_id))
    union all
    select (w.created_at at time zone 'Asia/Kolkata')::date from wins w, lim where w.user_id = p_user and w.created_at >= _ist_start(lim.d0)
  )
  select ev.d, count(*)::int from ev, ok where ok.v group by ev.d order by ev.d
$$;

-- ================================================================ seasons + nightly jobs
/** Closes finished seasons: snapshots season Rep and rank, rewards the top 10. Lifetime Rep never changes. */
create or replace function public.season_close_job() returns int
language plpgsql security definer set search_path = public as $$
declare s seasons; closed int := 0; r record;
begin
  perform _ensure_season();
  for s in select * from seasons where closed_at is null and ends_on < today_ist() order by starts_on loop
    insert into season_results (season_id, user_id, rep, place, rank)
      select s.id, x.user_id, x.pts, rank() over (order by x.pts desc), rank_for(pr.rep, (select count(*)::int from project_contributors pc where pc.user_id = x.user_id))
      from (select e.user_id, sum(e.points)::int pts from rep_events e
            where e.created_at >= _ist_start(s.starts_on) and e.created_at < _ist_start(s.ends_on + 1) group by e.user_id having sum(e.points) > 0) x
      join profiles pr on pr.id = x.user_id where not pr.is_seed
      on conflict do nothing;
    for r in select user_id from season_results where season_id = s.id and place <= 10 loop
      perform _award_badge(r.user_id, 'season_top10', 'season', true);
      perform evaluate_badges(r.user_id, false, true);
    end loop;
    -- Ambassadors carry their best tier one season forward while they re-earn it.
    update ambassadors set last_season_tier = tier where active;
    update seasons set closed_at = now() where id = s.id;
    closed := closed + 1;
  end loop;
  return closed;
end $$;

create or replace function public.rewards_nightly_job() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; closed int; activated int := 0; evaluated int := 0;
begin
  closed := season_close_job();
  -- Referrals count once the referred member is still active 14 days after joining (+10 Rep to the ambassador).
  for r in select rf.referred_id, rf.referrer_id from referrals rf join profiles p on p.id = rf.referred_id
           where rf.active_at is null and p.created_at <= now() - interval '14 days' and p.last_seen_at >= p.created_at + interval '14 days' and not p.banned loop
    update referrals set active_at = now() where referred_id = r.referred_id;
    perform add_rep(r.referrer_id, 'Referral active after 14 days', 10, r.referred_id);
    activated := activated + 1;
  end loop;
  for r in select user_id from ambassadors loop perform _refresh_ambassador(r.user_id, true); end loop;
  for r in select id from profiles where not is_seed and not banned loop
    begin
      perform evaluate_badges(r.id, true, true);
      evaluated := evaluated + 1;
    exception when others then raise warning 'rewards nightly %: %', r.id, sqlerrm;
    end;
  end loop;
  return jsonb_build_object('seasons_closed', closed, 'referrals_activated', activated, 'evaluated', evaluated);
end $$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'shipyard-rewards-nightly';
    -- 03:45 IST = 22:15 UTC
    perform cron.schedule('shipyard-rewards-nightly', '15 22 * * *', 'select public.rewards_nightly_job()');
  end if;
end $$;

-- ================================================================ backfill (quiet: no notification flood for old achievements)
select public._ensure_season();
insert into public.user_badges (user_id, badge_id, source)
  select p.id, b.id, 'backfill' from public.profiles p join public.badges_catalog b on b.name = any(p.badges)
  on conflict do nothing;
do $$
declare r record;
begin
  for r in select id from public.profiles loop
    perform public.evaluate_badges(r.id, true, false);
  end loop;
end $$;

-- ================================================================ grants
revoke all on function public._ist_start(date), public._season_start(date), public._season_id(date), public._ensure_season(),
  public._helpful_count(text, timestamptz), public._learners_levelled(text), public._mentor_rank(text), public._amb_rank(text),
  public._college_position(text), public._reward_metrics(text, boolean), public._award_badge(text, text, text, boolean),
  public._holds(text, text), public._sync_badge_names(text), public._refresh_pro(text), public.evaluate_badges(text, boolean, boolean),
  public._rewards_trigger(), public._ensure_codes(text), public._ambassador_stats(text), public._refresh_ambassador(text, boolean),
  public.season_close_job(), public.rewards_nightly_job(), public.protect_reward_fields(), public.dedupe_badges()
  from public, anon, authenticated;

revoke all on function public.rank_for(int, int), public.rank_level(text), public.skill_rank(text), public.mentor_tier_for(text, boolean, numeric, int),
  public.ambassador_tier_for(int, int, int), public.evaluate_my_rewards(), public.equip_cosmetic(text, text),
  public.admin_grant_cosmetic(text, text), public.admin_grant_badge(text, text), public.admin_grant_pro(text, int, text),
  public.apply_ambassador(text, text), public.review_ambassador(text, boolean, text), public.set_ambassador_active(text, boolean),
  public.redeem_invite_code(text), public.log_ambassador_event(text, date, int, text), public.verify_ambassador_event(text, boolean),
  public.my_ambassador(), public.ambassador_admin(), public.leaderboard(text, text, text, int), public.college_leaderboard(text),
  public.reward_profile(text), public.badge_board(text), public.my_cosmetics(), public.activity_days(text, int)
  from public, anon;
grant execute on function public.rank_for(int, int), public.rank_level(text), public.skill_rank(text), public.mentor_tier_for(text, boolean, numeric, int),
  public.ambassador_tier_for(int, int, int), public.evaluate_my_rewards(), public.equip_cosmetic(text, text),
  public.admin_grant_cosmetic(text, text), public.admin_grant_badge(text, text), public.admin_grant_pro(text, int, text),
  public.apply_ambassador(text, text), public.review_ambassador(text, boolean, text), public.set_ambassador_active(text, boolean),
  public.redeem_invite_code(text), public.log_ambassador_event(text, date, int, text), public.verify_ambassador_event(text, boolean),
  public.my_ambassador(), public.ambassador_admin(), public.leaderboard(text, text, text, int), public.college_leaderboard(text),
  public.reward_profile(text), public.badge_board(text), public.my_cosmetics(), public.activity_days(text, int)
  to authenticated;
