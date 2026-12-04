-- 0048: first batch of the 20-item redesign, each judged 8+ (2026-12-04). Art keys live in src/components/fx/illo
-- (decos2/decos3/platesHd/coversHd/effectsHd/cards2). Idempotent.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('hd_deco_kitsune_mask',    'avatar_frame',   'Kitsune Mask',         'A white fox mask tied on with a red and gold cord, a jingle bell and drifting sakura.', '{"illo":"kitsune_mask"}',    'default', null, 'Free for everyone', null, 'legendary', -97),
  ('hd_deco_chrome_heart',    'avatar_frame',   'Chrome Crush',         'A chunky liquid-chrome heart with a keyhole, and its little key dangling from the ring.', '{"illo":"chrome_heart"}',    'default', null, 'Free for everyone', null, 'epic',      -96),
  ('hd_deco_strawberry_milk', 'avatar_frame',   'Strawberry Milk',      'A happy carton with a bendy straw in a pink splash of berries and hearts.',              '{"illo":"strawberry_milk"}', 'default', null, 'Free for everyone', null, 'rare',      -95),
  ('hd_plate_sakura_night',   'name_banner',    'Sakura Moonlight',     'A blossom branch sways in front of a glowing moon, with a little paper lantern.',       '{"illo":"sakura_night"}',    'default', null, 'Free for everyone', null, 'epic',      -99),
  ('hd_fx_starfall',          'profile_effect', 'Starfall',             'Shooting stars streak past while a tiny sailboat constellation draws itself.',          '{"illo":"starfall"}',        'default', null, 'Free for everyone', null, 'legendary', -99),
  ('hd_cover_lofi_room',      'profile_cover',  'Midnight Commit',      'A sleepy cat naps beside a glowing code monitor under twinkling fairy lights.',        '{"illo":"lofi_room"}',       'default', null, 'Free for everyone', null, 'epic',      -99),
  ('hd_cover_aurora_lake',    'profile_cover',  'Aurora Lake',          'Northern lights ripple over snowy peaks and glow back from a still lake.',             '{"illo":"aurora_lake"}',     'default', null, 'Free for everyone', null, 'legendary', -98),
  ('hd_cover_sunset_rooftops','profile_cover',  'Golden Hour Rooftops', 'A rooftop cat watches the sun melt into the city while sparrows line the wires.',       '{"illo":"sunset_rooftops"}', 'default', null, 'Free for everyone', null, 'rare',      -97),
  ('hd_card_sakura_sparrows', 'card_frame',     'Sakura Sparrows',      'Two round fluffy sparrows snuggle on a cherry branch while petals drift down.',         '{"illo":"sakura_sparrows"}', 'default', null, 'Free for everyone', null, 'epic',      -98),
  ('hd_card_book_nook',       'card_frame',     'Book Nook',            'An owl in tiny glasses reads by candlelight on a cozy stack of books.',                '{"illo":"book_nook"}',       'default', null, 'Free for everyone', null, 'rare',      -97)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
