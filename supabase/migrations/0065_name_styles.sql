-- 0065: Name styles (shop drop 1). Animated shader fills on the display name (src/components/fx/shaders.ts TEXT).
-- art.bundle ties three of them to the drop-1 bundles. Free while testing: set unlock/pricing before launch.
insert into public.cosmetics (id, type, name, description, art, unlock_kind, unlock_badge, unlock_text, hold_rule, rarity, sort) values
  ('drop1_name_ember', 'name_colour', 'Ember Flicker', 'Your name burns: flickering flame colours with a warm glow.', '{"fx":"fire","colors":["#FFE08A","#FF6A2B","#9A1F0E"],"glow":true,"hex":"#FF8A3D","bundle":"Oni Matsuri"}', 'default', null, 'Free during testing', null, 'legendary', -140),
  ('drop1_name_moonlit', 'name_colour', 'Moonlit', 'Silver moonlight sweeps across your name, with stars twinkling inside the letters.', '{"fx":"moon","colors":["#F4F1FF","#9DB4FF","#6B5BD6"],"glow":true,"hex":"#C9D4FF","bundle":"Counting Sheep"}', 'default', null, 'Free during testing', null, 'epic', -141),
  ('drop1_name_jade', 'name_colour', 'Jade Leaf', 'Deep jade and celadon, with leaf veins drifting through and a gold glint.', '{"fx":"jade","colors":["#C9F2DC","#1F8A62","#F2C14E"],"hex":"#4FC593","bundle":"Jade Crane"}', 'default', null, 'Free during testing', null, 'epic', -142),
  ('drop1_name_gold', 'name_colour', 'Gold Leaf', 'Beaten gold leaf with a moving shine and glittering flecks.', '{"fx":"gold","colors":["#FFF1B8","#E0A526","#8A5A12"],"hex":"#F2C14E"}', 'default', null, 'Free during testing', null, 'legendary', -143),
  ('drop1_name_sakura', 'name_colour', 'Sakura Bloom', 'Blush pink and white, with cherry petals drifting across your name.', '{"fx":"sakura","colors":["#FF9EC4","#FFE4EF","#FFFFFF"],"glow":true,"hex":"#FFB3D1"}', 'default', null, 'Free during testing', null, 'epic', -144),
  ('drop1_name_terminal', 'name_colour', 'Terminal', 'Phosphor-green monospace with scanlines and a cursor, straight off a CRT.', '{"fx":"term","colors":["#5BD49B","#D8FFE9","#0B2A1C"],"hex":"#5BD49B","style":"mono","wrap":"cursor"}', 'default', null, 'Free during testing', null, 'rare', -145)
on conflict (id) do update set name = excluded.name, description = excluded.description, art = excluded.art,
  unlock_kind = excluded.unlock_kind, unlock_badge = excluded.unlock_badge, unlock_text = excluded.unlock_text,
  rarity = excluded.rarity, sort = excluded.sort, hidden = false;
