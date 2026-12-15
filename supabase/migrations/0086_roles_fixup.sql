-- 0086: Krishna is krish11, so krish22 loses Founding Tester. The founder (nirmalplays) is a Verified member, not team.
delete from public.user_cosmetics
 where cosmetic_id = 'v4_title_founding_tester' and user_id = (select id from public.profiles where username = 'krish22');
update public.profiles set equipped_title = null, title = ''
 where username = 'krish22' and equipped_title = 'v4_title_founding_tester';

delete from public.member_roles where role = 'team' and user_id = (select id from public.profiles where username = 'nirmalplays');
insert into public.member_roles (user_id, role, granted_by, note)
select id, 'verified', id, 'Founder' from public.profiles where username = 'nirmalplays'
on conflict (user_id, role) do nothing;
select public._sync_verified(id) from public.profiles where username = 'nirmalplays';
