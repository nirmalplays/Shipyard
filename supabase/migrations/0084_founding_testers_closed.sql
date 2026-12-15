-- 0084: "Founding Tester" is closed. Only the members listed below keep it; nobody else can get it any more:
-- not on sign-up (the early-access trigger and flag are off) and not by being an admin (admins used to see every
-- 'admin' title as owned). The owner can still grant it by hand through user_cosmetics. Idempotent.

update public.app_flags set enabled = false, updated_at = now() where key = 'founding_testers';
drop trigger if exists profiles_founding_tester on public.profiles;

create or replace function public._title_owned(uid text, cz cosmetics, is_adm boolean) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select cz.unlock_kind = 'default'
      or (is_adm and cz.unlock_kind = 'admin' and cz.id <> 'v4_title_founding_tester')
      or exists (select 1 from user_cosmetics where user_id = uid and cosmetic_id = cz.id)
$$;

-- Keepers (2026-12-15): Krishna, Krish (until the owner confirms which one is Krishna), Naipunya, Nirmal, Viz, Betty,
-- Kaameshwar, Kanishk and the official Shipyard Support account.
with keep as (
  select id from public.profiles where username in ('krish11', 'krish22', 'naipunya', 'nirmalplays', 'viz', 'betty', 'kaamez', 'kanishk', 'shipyard.support')
)
delete from public.user_cosmetics
 where cosmetic_id = 'v4_title_founding_tester' and user_id not in (select id from keep);

update public.profiles p
   set equipped_title = null, title = ''
 where p.equipped_title = 'v4_title_founding_tester'
   and not exists (select 1 from public.user_cosmetics u where u.user_id = p.id and u.cosmetic_id = 'v4_title_founding_tester');
